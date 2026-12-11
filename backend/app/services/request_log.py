"""Save one row per API request for the admin's API Monitoring (route template, status, time).

Called by RequestContextMiddleware after the response is sent. It uses the app's own
database dependency (so tests write into their rolled-back test transaction), never the
request body, query string or headers. Old rows are pruned now and then.
"""

import logging
import random
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete

from app.core.config import get_settings
from app.database.session import get_db
from app.models import RequestLog, SystemLog

logger = logging.getLogger("applymate")
PRUNE_CHANCE = 1 / 500


def _session_factory(app):
    return app.dependency_overrides.get(get_db, get_db)


def save_request(app, *, method: str, route: str, status_code: int, duration_ms: int, user_id) -> None:
    if not get_settings().REQUEST_LOGGING_ENABLED:
        return
    sessions = _session_factory(app)()
    try:
        db = next(sessions)
        db.add(RequestLog(method=method[:8], route=route[:200], status_code=status_code, duration_ms=duration_ms, user_id=user_id))
        if random.random() < PRUNE_CHANCE:
            cutoff = datetime.now(UTC) - timedelta(days=get_settings().LOG_RETENTION_DAYS)
            db.execute(delete(RequestLog).where(RequestLog.created_at < cutoff))
            db.execute(delete(SystemLog).where(SystemLog.created_at < cutoff))
        db.commit()
    except Exception:  # monitoring must never break anything
        logger.warning("Could not save the request log", exc_info=True)
    finally:
        sessions.close()


def save_unhandled_error(app, *, route: str, error_type: str, user_id) -> None:
    """An unexpected server error: only its class name and route are kept (messages can contain data)."""
    sessions = _session_factory(app)()
    try:
        db = next(sessions)
        db.rollback()  # the failed request may have left the session mid-transaction
        db.add(SystemLog(category="app", level="error", event="unhandled_error", message=f"Unexpected {error_type}", route=route[:200], user_id=user_id))
        db.commit()
    except Exception:
        logger.warning("Could not save the error log", exc_info=True)
    finally:
        sessions.close()
