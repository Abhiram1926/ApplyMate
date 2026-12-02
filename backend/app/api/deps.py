"""Reusable FastAPI dependencies.

    def list_applications(db: DbSession, user: CurrentUser): ...

`CurrentUser` makes an endpoint protected: FastAPI runs `get_current_user` first, which
reads the "Authorization: Bearer <token>" header, verifies the JWT and loads the user.
No valid token -> 401 before the endpoint code even runs.
"""

from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import AuthenticationError
from app.core.rate_limit import enforce
from app.core.config import get_settings
from app.core.security import decode_access_token
from app.database.session import get_db
from app.models import User

# auto_error=False: we raise our own error so the response uses our standard format.
bearer_scheme = HTTPBearer(auto_error=False, description="Paste the access_token from /auth/login")

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> User:
    if credentials is None:
        raise AuthenticationError("Not authenticated")

    user_id = decode_access_token(credentials.credentials)
    if user_id is None:
        raise AuthenticationError("Your session has expired or is invalid. Please log in again.")

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Account not found or disabled")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def ai_rate_limit(user: CurrentUser) -> None:
    """Per-USER limit for AI endpoints (each call costs money/quota)."""
    enforce(f"ai:{user.id}", get_settings().AI_RATE_LIMIT_PER_MINUTE)


AIRateLimit = Depends(ai_rate_limit)


def _optional_provider():
    from app.services.ai.provider import get_optional_ai_provider

    return get_optional_ai_provider()


# The AI provider, or None when GEMINI_API_KEY is missing (used for best-effort indexing).
OptionalAIProvider = Annotated[object | None, Depends(_optional_provider)]
