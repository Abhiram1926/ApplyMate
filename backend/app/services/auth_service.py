"""Authentication business logic. No HTTP here, only rules and database work."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from datetime import UTC, datetime, timedelta

from app.core.config import get_settings
from app.core.errors import AuthenticationError, ConflictError, ForbiddenError, ValidationAppError
from app.core.security import DUMMY_HASH, hash_password, hash_reset_secret, new_reset_secret, password_needs_rehash, verify_password
from app.models import PasswordResetToken, User
from app.schemas.auth import PasswordChange, ProfileUpdate, RegisterRequest
from app.services import email_service, platform_service
from app.services.system_log import log_event

INVALID_CREDENTIALS = "Incorrect email or password"
INVALID_RESET_LINK = "This reset link is invalid or has expired. Ask for a new one."


class UseAdminLoginError(ForbiddenError):
    code = "use_admin_login"


def normalize_email(email: str) -> str:
    return email.strip().lower()


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == normalize_email(email)))


def register_user(db: Session, data: RegisterRequest) -> User:
    if not platform_service.get_setting(db, "registration_open"):
        raise ForbiddenError("New sign-ups are paused right now. Please try again later.")
    if get_user_by_email(db, data.email):
        raise ConflictError("An account with this email already exists")
    user = User(
        email=normalize_email(data.email),
        full_name=data.full_name,
        password_hash=hash_password(data.password),
        role="user",  # always: nobody can register as an administrator
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate(db: Session, email: str, password: str, *, portal: str = "user") -> User:
    """Check the credentials for one portal. Failures are written to system_logs (no password, no email)."""
    user = get_user_by_email(db, email)
    if user is None:
        # Spend the same time as a real check, then fail with the SAME message.
        # Different messages ("no such user" vs "wrong password") would let attackers find emails.
        verify_password(password, DUMMY_HASH)
        _login_failed(db, portal, "unknown_account")
    if not verify_password(password, user.password_hash):
        _login_failed(db, portal, "wrong_password", user.id)
    if portal == "admin" and user.role != "admin":
        # Same message as a wrong password: the admin login never reveals which emails exist.
        _login_failed(db, portal, "not_an_admin", user.id)
    if not user.is_active:
        log_event(db, category="auth", level="warning", event="login_blocked_deactivated", user_id=user.id, route=f"{portal} login")
        raise AuthenticationError("This account has been deactivated. Please contact support.")
    if portal == "user" and user.role == "admin":
        raise UseAdminLoginError("This is an administrator account. Please use the admin login.")

    if password_needs_rehash(user.password_hash):  # silently upgrade old hashes
        user.password_hash = hash_password(password)
    if portal == "admin":
        log_event(db, category="auth", event="admin_login", user_id=user.id, route="admin login", commit=False)
    db.commit()
    return user


def _login_failed(db: Session, portal: str, reason: str, user_id=None):
    log_event(db, category="auth", level="warning", event="login_failed", message=f"Failed {portal} login ({reason.replace('_', ' ')})", route=f"{portal} login", user_id=user_id)
    raise AuthenticationError(INVALID_CREDENTIALS)


def logout(db: Session, user: User) -> None:
    """Revoke EVERY token of this account (all devices): they carry the old token_version."""
    user.token_version += 1
    db.commit()


# ---------- forgot / reset password ----------


def create_reset_link(db: Session, user: User, *, by_admin: bool = False) -> tuple[str, datetime]:
    """A one-time link (only its hash is stored). Older unused links for this user stop working."""
    now = datetime.now(UTC)
    for old in db.scalars(select(PasswordResetToken).where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))):
        old.used_at = now
    secret, digest = new_reset_secret()
    expires_at = now + timedelta(minutes=get_settings().PASSWORD_RESET_EXPIRE_MINUTES)
    db.add(PasswordResetToken(user_id=user.id, token_hash=digest, expires_at=expires_at, created_by_admin=by_admin))
    db.commit()
    return f"{get_settings().FRONTEND_URL.rstrip('/')}/reset-password?token={secret}", expires_at


def request_password_reset(db: Session, email: str) -> None:
    """Always succeeds from the caller's point of view, so it never reveals which emails exist."""
    user = get_user_by_email(db, email)
    if user is None or not user.is_active:
        return
    if not email_service.email_enabled():
        log_event(db, category="auth", event="password_reset_requested", message="Reset requested; e-mail is not set up, so an admin must create the link", user_id=user.id)
        return
    link, _ = create_reset_link(db, user)
    minutes = get_settings().PASSWORD_RESET_EXPIRE_MINUTES
    sent = email_service.send_email(
        user.email,
        "Reset your ApplyMate password",
        f"Hi {user.full_name},\n\nOpen this link to choose a new password (it works once, for {minutes} minutes):\n{link}\n\n"
        "If you didn't ask for this, you can ignore this e-mail.\n\nApplyMate",
    )
    log_event(db, category="auth", level="info" if sent else "warning", event="password_reset_email_sent" if sent else "password_reset_email_failed", user_id=user.id)


def reset_password(db: Session, secret: str, new_password: str) -> None:
    token = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_reset_secret(secret)))
    now = datetime.now(UTC)
    if token is None or token.used_at is not None or token.expires_at <= now:
        raise ValidationAppError(INVALID_RESET_LINK)
    user = db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise ValidationAppError(INVALID_RESET_LINK)
    user.password_hash = hash_password(new_password)
    user.token_version += 1  # signs out every device that used the old password
    token.used_at = now
    log_event(db, category="auth", event="password_reset", user_id=user.id, commit=False)
    db.commit()


def update_profile(db: Session, user: User, data: ProfileUpdate) -> User:
    user.full_name = data.full_name.strip()
    user.target_role = data.target_role.strip() if data.target_role and data.target_role.strip() else None
    db.commit()
    db.refresh(user)
    return user


def change_password(db: Session, user: User, data: PasswordChange) -> None:
    if not verify_password(data.current_password, user.password_hash):
        raise ValidationAppError("Current password is incorrect")
    if data.current_password == data.new_password:
        raise ValidationAppError("New password must be different from the current one")
    user.password_hash = hash_password(data.new_password)
    user.token_version += 1  # other devices are signed out; the caller gets a fresh token
    db.commit()


def delete_account(db: Session, user: User) -> None:
    """Deletes the user; ON DELETE CASCADE removes all their data."""
    db.delete(user)
    db.commit()
