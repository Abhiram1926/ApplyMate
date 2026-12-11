"""AI monitoring: measure every AI call, store it, summarise it, enforce a daily budget.

How an event travels:
  1. A request to an AI-using route starts collecting (track_ai_usage dependency).
  2. The provider times every Gemini call and calls record(...). That writes one log line
     (visible in Render's logs) and adds the event to the request's list.
  3. When the request ends, success OR error, the list is saved to ai_usage_events.

Why a ContextVar? The provider doesn't know which user or route it serves, and it
shouldn't: it stays a thin wrapper around Gemini. A ContextVar is a per-request global:
each request sees only its own list, even when many run at the same time.
"""

import logging
import time
import uuid
from contextvars import ContextVar
from datetime import UTC, datetime, timedelta

from sqlalchemy import Integer, cast, func, select
from sqlalchemy.orm import Session

from app.models import AIUsageEvent, User

logger = logging.getLogger("applymate.ai.usage")

_events: ContextVar[list[dict] | None] = ContextVar("ai_usage_events", default=None)


def start_collecting() -> list[dict]:
    bucket: list[dict] = []
    _events.set(bucket)
    return bucket


def record(*, operation: str, model: str, started: float, success: bool, error_code: str | None = None, usage=None, items: int | None = None) -> None:
    """Called by the provider after every request to the AI service (also failed ones)."""
    event = {
        "operation": operation,
        "model": model,
        "success": success,
        "error_code": error_code,
        "latency_ms": round((time.perf_counter() - started) * 1000),
        "prompt_tokens": getattr(usage, "prompt_tokens", None),
        "output_tokens": getattr(usage, "output_tokens", None),
        "total_tokens": getattr(usage, "total_tokens", None),
        "items": items,
    }
    logger.info(
        "ai_call op=%s model=%s ok=%s latency_ms=%s tokens=%s%s",
        operation, model, success, event["latency_ms"], event["total_tokens"], f" error={error_code}" if error_code else "",
    )
    bucket = _events.get()
    if bucket is not None:
        bucket.append(event)


def save_events(db: Session, user_id: uuid.UUID, endpoint: str, events: list[dict], *, request_failed: bool) -> None:
    """Persist the request's events. Monitoring must NEVER break a request, so errors are only logged."""
    try:
        if request_failed:
            # The request may have stopped half-way: never commit its unfinished changes with our events.
            db.rollback()
        db.add_all(AIUsageEvent(user_id=user_id, endpoint=endpoint[:120], **event) for event in events)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Could not save %s AI usage event(s)", len(events))


def start_of_today() -> datetime:
    """Budgets reset at midnight UTC (simple, and the same for every server)."""
    return datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)


def tokens_used_today(db: Session, user: User) -> int:
    return db.scalar(
        select(func.coalesce(func.sum(AIUsageEvent.total_tokens), 0)).where(
            AIUsageEvent.user_id == user.id, AIUsageEvent.created_at >= start_of_today()
        )
    )


def _group(db: Session, column, filters) -> list[dict]:
    rows = db.execute(
        select(
            column,
            func.count(),
            func.count().filter(AIUsageEvent.success.is_(False)),
            func.coalesce(func.sum(AIUsageEvent.total_tokens), 0),
            cast(func.avg(AIUsageEvent.latency_ms), Integer),
        )
        .where(*filters)
        .group_by(column)
        .order_by(func.coalesce(func.sum(AIUsageEvent.total_tokens), 0).desc())
    ).all()
    return [{"name": name, "calls": calls, "errors": errors, "total_tokens": tokens, "avg_latency_ms": latency} for name, calls, errors, tokens, latency in rows]


def usage_summary(db: Session, user: User | None, days: int, daily_limit: int) -> dict:
    """AI usage for one user, or for the whole platform when user is None (admin AI analytics)."""
    since = datetime.now(UTC) - timedelta(days=days)
    mine = (AIUsageEvent.created_at >= since,) + ((AIUsageEvent.user_id == user.id,) if user else ())
    calls, errors, tokens, avg_latency, p95_latency = db.execute(
        select(
            func.count(),
            func.count().filter(AIUsageEvent.success.is_(False)),
            func.coalesce(func.sum(AIUsageEvent.total_tokens), 0),
            cast(func.avg(AIUsageEvent.latency_ms), Integer),
            # p95: 95% of calls were faster than this. Averages hide slow outliers; percentiles don't.
            cast(func.percentile_cont(0.95).within_group(AIUsageEvent.latency_ms), Integer),
        ).where(*mine)
    ).one()

    day = func.date_trunc("day", AIUsageEvent.created_at)
    daily = db.execute(
        select(day, func.count(), func.coalesce(func.sum(AIUsageEvent.total_tokens), 0)).where(*mine).group_by(day).order_by(day)
    ).all()
    recent_errors = db.scalars(
        select(AIUsageEvent).where(*mine, AIUsageEvent.success.is_(False)).order_by(AIUsageEvent.created_at.desc()).limit(10)
    ).all()

    return {
        "days": days,
        "daily_token_limit": daily_limit or None,
        "tokens_today": tokens_used_today(db, user) if user else db.scalar(
            select(func.coalesce(func.sum(AIUsageEvent.total_tokens), 0)).where(AIUsageEvent.created_at >= start_of_today())
        ),
        "totals": {
            "calls": calls,
            "errors": errors,
            "error_rate": round(errors / calls, 4) if calls else None,
            "total_tokens": tokens,
            "avg_latency_ms": avg_latency,
            "p95_latency_ms": p95_latency,
        },
        "by_endpoint": _group(db, AIUsageEvent.endpoint, mine),
        "by_operation": _group(db, AIUsageEvent.operation, mine),
        "by_model": _group(db, AIUsageEvent.model, mine),
        "daily": [{"date": moment.date().isoformat(), "calls": count, "total_tokens": total} for moment, count, total in daily],
        "recent_errors": [
            {"created_at": e.created_at, "endpoint": e.endpoint, "operation": e.operation, "error_code": e.error_code, "model": e.model}
            for e in recent_errors
        ],
    }
