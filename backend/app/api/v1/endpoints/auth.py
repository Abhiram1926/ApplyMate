"""Authentication endpoints: /api/v1/auth/...

Two logins, one account table:
  POST /auth/login        job seekers (user portal). Admin accounts are sent to the admin login.
  POST /auth/admin/login  administrators only. Anyone else gets the same "incorrect" message.
Registration always creates a job-seeker account; administrators are created with the
`python -m app.scripts.create_admin` command, never through the API.
"""

from fastapi import APIRouter, status

from app.api.deps import AnyAccount, CurrentUser, DbSession
from app.core.rate_limit import AuthRateLimit
from app.core.security import create_access_token
from app.models import User
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    PasswordChange,
    ProfileUpdate,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserRead,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])

FORGOT_PASSWORD_MESSAGE = (
    "If an account exists for that email, we've sent a reset link. "
    "No e-mail? Ask an administrator to send you a reset link."
)


def _token_response(user: User, *, remember: bool = False) -> TokenResponse:
    scope = "admin" if user.is_admin else "user"
    token, expires_in = create_access_token(user.id, scope=scope, version=user.token_version, remember=remember)
    return TokenResponse(access_token=token, expires_in=expires_in, user=UserRead.model_validate(user))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED, dependencies=[AuthRateLimit])
def register(data: RegisterRequest, db: DbSession):
    """Create a job-seeker account and log the user in immediately."""
    user = auth_service.register_user(db, data)
    return _token_response(user)


@router.post("/login", response_model=TokenResponse, dependencies=[AuthRateLimit])
def login(data: LoginRequest, db: DbSession):
    """User-portal login. An administrator account gets 403 `use_admin_login`."""
    user = auth_service.authenticate(db, data.email, data.password, portal="user")
    return _token_response(user, remember=data.remember_me)


@router.post("/admin/login", response_model=TokenResponse, dependencies=[AuthRateLimit])
def admin_login(data: LoginRequest, db: DbSession):
    """Admin-portal login: only administrator accounts. Admin sessions are shorter (30 min / 8 h)."""
    user = auth_service.authenticate(db, data.email, data.password, portal="admin")
    return _token_response(user, remember=data.remember_me)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(user: AnyAccount, db: DbSession):
    """Sign out everywhere: every token issued to this account so far stops working."""
    auth_service.logout(db, user)


@router.post("/forgot-password", response_model=MessageResponse, status_code=status.HTTP_202_ACCEPTED, dependencies=[AuthRateLimit])
def forgot_password(data: ForgotPasswordRequest, db: DbSession):
    """Sends a one-time reset link if e-mail is set up. Same answer whether or not the account exists."""
    auth_service.request_password_reset(db, data.email)
    return MessageResponse(message=FORGOT_PASSWORD_MESSAGE)


@router.post("/reset-password", response_model=MessageResponse, dependencies=[AuthRateLimit])
def reset_password(data: ResetPasswordRequest, db: DbSession):
    auth_service.reset_password(db, data.token, data.new_password)
    return MessageResponse(message="Your password has been changed. You can log in now.")


@router.get("/me", response_model=UserRead)
def read_me(user: AnyAccount):
    return user


@router.put("/me", response_model=UserRead)
def update_me(data: ProfileUpdate, user: AnyAccount, db: DbSession):
    return auth_service.update_profile(db, user, data)


@router.post("/change-password", response_model=TokenResponse)
def change_password(data: PasswordChange, user: AnyAccount, db: DbSession):
    """Changes the password, signs out other devices, and returns a fresh token for this one."""
    auth_service.change_password(db, user, data)
    return _token_response(user)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(user: CurrentUser, db: DbSession):
    """Permanently delete the account and ALL associated data (job-seeker accounts only)."""
    auth_service.delete_account(db, user)
