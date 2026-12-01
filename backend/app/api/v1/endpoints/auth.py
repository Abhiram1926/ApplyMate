"""Authentication endpoints: /api/v1/auth/..."""

from fastapi import APIRouter, status

from app.api.deps import CurrentUser, DbSession
from app.core.rate_limit import AuthRateLimit
from app.core.security import create_access_token
from app.models import User
from app.schemas.auth import LoginRequest, PasswordChange, ProfileUpdate, RegisterRequest, TokenResponse, UserRead
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _token_response(user: User) -> TokenResponse:
    token, expires_in = create_access_token(user.id)
    return TokenResponse(access_token=token, expires_in=expires_in, user=UserRead.model_validate(user))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED, dependencies=[AuthRateLimit])
def register(data: RegisterRequest, db: DbSession):
    """Create an account and log the user in immediately."""
    user = auth_service.register_user(db, data)
    return _token_response(user)


@router.post("/login", response_model=TokenResponse, dependencies=[AuthRateLimit])
def login(data: LoginRequest, db: DbSession):
    user = auth_service.authenticate(db, data.email, data.password)
    return _token_response(user)


@router.get("/me", response_model=UserRead)
def read_me(user: CurrentUser):
    return user


@router.put("/me", response_model=UserRead)
def update_me(data: ProfileUpdate, user: CurrentUser, db: DbSession):
    return auth_service.update_profile(db, user, data)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(data: PasswordChange, user: CurrentUser, db: DbSession):
    auth_service.change_password(db, user, data)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(user: CurrentUser, db: DbSession):
    """Permanently delete the account and ALL associated data."""
    auth_service.delete_account(db, user)
