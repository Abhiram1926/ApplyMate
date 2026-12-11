"""Reusable FastAPI dependencies.

    def list_applications(db: DbSession, user: CurrentUser): ...

`CurrentUser` makes an endpoint protected: FastAPI runs `get_current_user` first, which
reads the "Authorization: Bearer <token>" header, verifies the JWT and loads the user.
No valid token -> 401 before the endpoint code even runs.
`CurrentAdmin` does the same for the admin portal: only administrator accounts, signed in
through the admin login, get past it (everyone else: 401 or 403).
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import AIBudgetExceededError, AuthenticationError, ForbiddenError, ServiceUnavailableError
from app.core.rate_limit import enforce
from app.core.config import get_settings
from app.core.security import decode_token_claims
from app.database.session import get_db
from app.models import User

# auto_error=False: we raise our own error so the response uses our standard format.
bearer_scheme = HTTPBearer(auto_error=False, description="Paste the access_token from /auth/login")

DbSession = Annotated[Session, Depends(get_db)]


LAST_SEEN_EVERY = timedelta(hours=1)


def _authenticate(request: Request, db: Session, credentials: HTTPAuthorizationCredentials | None, portal: str) -> User:
    """Who is calling, checked on the SERVER for every request (the frontend is never trusted):

    1. a valid, unexpired, untampered token
    2. the account still exists and is active
    3. the token was not revoked (logout, password change/reset, deactivation bump token_version)
    4. the token comes from this portal's login AND the account's role (loaded from the
       database, not from the token) matches: user APIs are for job seekers, admin APIs for admins.
    """
    if credentials is None:
        raise AuthenticationError("Not authenticated")

    claims = decode_token_claims(credentials.credentials)
    if claims is None:
        raise AuthenticationError("Your session has expired or is invalid. Please log in again.")

    user = db.get(User, claims.user_id)
    if user is None or not user.is_active or claims.version != user.token_version:
        raise AuthenticationError("Your session has ended. Please log in again.")

    expected_role = "admin" if portal == "admin" else "user"
    if claims.scope != portal or user.role != expected_role:
        if portal == "admin":
            raise ForbiddenError("You don't have permission to access this.")
        raise ForbiddenError("This is an administrator account. Use the admin portal.")

    request.state.user_id = user.id  # for the request log (API monitoring)
    now = datetime.now(UTC)
    if user.last_seen_at is None or now - user.last_seen_at > LAST_SEEN_EVERY:
        user.last_seen_at = now  # "active users" on the admin dashboard; at most one write per hour
        db.commit()
    return user


def get_current_user(
    request: Request,
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> User:
    """A signed-in JOB SEEKER (user portal). Admin accounts get 403."""
    return _authenticate(request, db, credentials, "user")


def get_current_admin(
    request: Request,
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> User:
    """A signed-in ADMINISTRATOR (admin portal). Everyone else gets 401/403."""
    return _authenticate(request, db, credentials, "admin")


def get_any_account(
    request: Request,
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> User:
    """Either portal (used only by /auth/me and /auth/logout, which every account needs)."""
    claims = decode_token_claims(credentials.credentials) if credentials else None
    return _authenticate(request, db, credentials, claims.scope if claims else "user")


CurrentUser = Annotated[User, Depends(get_current_user)]
CurrentAdmin = Annotated[User, Depends(get_current_admin)]
AnyAccount = Annotated[User, Depends(get_any_account)]


def ai_rate_limit(user: CurrentUser, db: DbSession) -> None:
    """Per-USER limits for AI endpoints (each call costs money/quota):
    a short-term rate limit (calls per minute) and a daily token budget."""
    from app.services.ai import monitoring

    from app.services import platform_service

    settings = get_settings()
    if not platform_service.get_setting(db, "ai_features_enabled"):
        raise ServiceUnavailableError("AI features are paused for maintenance. Please try again later.")
    enforce(f"ai:{user.id}", settings.AI_RATE_LIMIT_PER_MINUTE)
    limit = platform_service.ai_daily_token_limit(db)
    if limit and monitoring.tokens_used_today(db, user) >= limit:
        raise AIBudgetExceededError(
            "You've reached today's AI usage limit. It resets at midnight UTC.", details={"daily_token_limit": limit}
        )


AIRateLimit = Depends(ai_rate_limit)


def _optional_provider():
    from app.services.ai.provider import get_optional_ai_provider

    return get_optional_ai_provider()


# The AI provider, or None when GEMINI_API_KEY is missing (used for best-effort indexing).
OptionalAIProvider = Annotated[object | None, Depends(_optional_provider)]


async def track_ai_usage(request: Request, user: CurrentUser, db: DbSession):
    """Collect every AI call made while handling this request and save them when it ends
    (also when it fails: failed calls are exactly what monitoring must see).

    async on purpose: it runs in the request's own context, so the list it creates is the
    one the provider appends to, even though the endpoint itself runs in a worker thread.
    """
    from app.services.ai import monitoring

    events = monitoring.start_collecting()
    failed = False
    try:
        yield
    except Exception:
        failed = True
        raise
    finally:
        if events:
            route = request.scope.get("route")
            endpoint = f"{request.method} {getattr(route, 'path', request.url.path)}"
            await run_in_threadpool(monitoring.save_events, db, user.id, endpoint, events, request_failed=failed)


AIUsageTracking = Depends(track_ai_usage)
