"""Authentication business logic. No HTTP here, only rules and database work."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AuthenticationError, ConflictError, ValidationAppError
from app.core.security import DUMMY_HASH, hash_password, password_needs_rehash, verify_password
from app.models import User
from app.schemas.auth import PasswordChange, ProfileUpdate, RegisterRequest

INVALID_CREDENTIALS = "Incorrect email or password"


def normalize_email(email: str) -> str:
    return email.strip().lower()


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == normalize_email(email)))


def register_user(db: Session, data: RegisterRequest) -> User:
    if get_user_by_email(db, data.email):
        raise ConflictError("An account with this email already exists")
    user = User(
        email=normalize_email(data.email),
        full_name=data.full_name,
        password_hash=hash_password(data.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate(db: Session, email: str, password: str) -> User:
    user = get_user_by_email(db, email)
    if user is None:
        # Spend the same time as a real check, then fail with the SAME message.
        # Different messages ("no such user" vs "wrong password") would let attackers find emails.
        verify_password(password, DUMMY_HASH)
        raise AuthenticationError(INVALID_CREDENTIALS)
    if not verify_password(password, user.password_hash) or not user.is_active:
        raise AuthenticationError(INVALID_CREDENTIALS)

    if password_needs_rehash(user.password_hash):  # silently upgrade old hashes
        user.password_hash = hash_password(password)
        db.commit()
    return user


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
    db.commit()


def delete_account(db: Session, user: User) -> None:
    """Deletes the user; ON DELETE CASCADE removes all their data."""
    db.delete(user)
    db.commit()
