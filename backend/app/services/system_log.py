"""Write rows to system_logs: errors, auth failures, AI errors and admin actions.

Rules: never log passwords, tokens, API keys, request bodies or AI prompts. Messages are
short, written by us (not copied from exceptions that might contain data), and truncated.
Logging must never break a request, so failures are swallowed (and printed to the server log).
"""

import logging
import uuid

from sqlalchemy.orm import Session

from app.models import SystemLog

logger = logging.getLogger("applymate")


def log_event(
    db: Session,
    *,
    category: str,
    event: str,
    level: str = "info",
    message: str | None = None,
    route: str | None = None,
    user_id: uuid.UUID | None = None,
    details: dict | None = None,
    commit: bool = True,
) -> None:
    try:
        db.add(SystemLog(category=category, level=level, event=event[:64], message=(message or None) and message[:500], route=route and route[:200], user_id=user_id, details=details))
        if commit:
            db.commit()
    except Exception:  # pragma: no cover - monitoring must never break the request
        logger.exception("Could not write a system log row")
        db.rollback()
