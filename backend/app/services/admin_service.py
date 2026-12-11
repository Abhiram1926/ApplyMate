"""Everything the admin portal reads and changes. All numbers come from real database rows.

Privacy rules:
  - never return password hashes, tokens or reset secrets
  - platform overviews are AGGREGATES: no application notes, job descriptions or resume text
  - user details show counts, not the content of a user's job search
"""

import csv
import io
import time
import uuid
from datetime import UTC, date, datetime, timedelta

import httpx
from sqlalchemy import Date, Integer, cast, func, or_, select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ForbiddenError, NotFoundError, ValidationAppError
from app.database.session import engine
from app.models import (
    AIUsageEvent,
    ChatSession,
    Company,
    DocumentChunk,
    Interview,
    JobApplication,
    RequestLog,
    Resume,
    SystemLog,
    User,
)
from app.models.enums import ApplicationStatus, DocumentSourceType, InterviewStatus
from app.services import auth_service, platform_service
from app.services.ai import monitoring
from app.services.system_log import log_event

SUBMITTED = [s for s in ApplicationStatus if s is not ApplicationStatus.WISHLIST]


def _now() -> datetime:
    return datetime.now(UTC)


def _count(db: Session, model, *where) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*where)) or 0


def _daily(db: Session, column, since: datetime, *where) -> list[dict]:
    """Rows per day since `since`, with empty days filled in (for charts)."""
    day = cast(func.date_trunc("day", column), Date)
    counts = dict(db.execute(select(day, func.count()).where(column >= since, *where).group_by(day)).all())
    start = since.date()
    return [{"date": (start + timedelta(days=i)).isoformat(), "count": counts.get(start + timedelta(days=i), 0)} for i in range((_now().date() - start).days + 1)]


# ---------- dashboard ----------


def dashboard(db: Session) -> dict:
    now = _now()
    since = now - timedelta(days=30)
    job_seeker = User.role == "user"
    total_users = _count(db, User, job_seeker)
    active_users = _count(db, User, job_seeker, User.is_active.is_(True))
    by_status = dict(db.execute(select(JobApplication.status, func.count()).group_by(JobApplication.status)).all())
    server_errors = _count(db, RequestLog, RequestLog.status_code >= 500, RequestLog.created_at >= since)
    ai_failures = _count(db, AIUsageEvent, AIUsageEvent.success.is_(False), AIUsageEvent.created_at >= since)

    recent_users = db.execute(
        select(User.id, User.full_name, User.email, User.is_active, User.created_at).where(job_seeker).order_by(User.created_at.desc()).limit(6)
    ).all()
    return {
        "cards": {
            "total_users": total_users,
            "active_users": active_users,
            "inactive_users": total_users - active_users,
            "users_seen_last_30_days": _count(db, User, job_seeker, User.last_seen_at >= since),
            "total_applications": sum(by_status.values()),
            "applications_submitted": sum(count for status, count in by_status.items() if status in SUBMITTED),
            "interviews_scheduled": _count(db, Interview, Interview.status == InterviewStatus.SCHEDULED),
            "offers_received": by_status.get(ApplicationStatus.OFFER, 0),
            "total_ai_requests": _count(db, AIUsageEvent),
            "platform_errors_30_days": server_errors + ai_failures,
        },
        "registrations_daily": _daily(db, User.created_at, since, job_seeker),
        "applications_daily": _daily(db, JobApplication.created_at, since),
        "ai_requests_daily": _daily(db, AIUsageEvent.created_at, since),
        "applications_by_status": [{"status": status.value, "count": by_status.get(status, 0)} for status in ApplicationStatus],
        "recent_users": [{"id": r.id, "full_name": r.full_name, "email": r.email, "is_active": r.is_active, "created_at": r.created_at} for r in recent_users],
        "recent_activity": [_log_row(row) for row in db.scalars(select(SystemLog).order_by(SystemLog.created_at.desc()).limit(10))],
    }


# ---------- users ----------


def _user_counts():
    apps = select(JobApplication.user_id, func.count().label("applications")).group_by(JobApplication.user_id).subquery()
    resumes = select(Resume.user_id, func.count().label("resumes")).group_by(Resume.user_id).subquery()
    return apps, resumes


def list_users(
    db: Session, *, search: str | None, status: str | None, role: str | None, registered_from: date | None, registered_to: date | None, page: int, page_size: int
) -> dict:
    apps, resumes = _user_counts()
    filters = []
    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        filters.append(or_(func.lower(User.full_name).like(term), func.lower(User.email).like(term)))
    if status in ("active", "inactive"):
        filters.append(User.is_active.is_(status == "active"))
    if role in ("user", "admin"):
        filters.append(User.role == role)
    if registered_from:
        filters.append(User.created_at >= datetime.combine(registered_from, datetime.min.time(), UTC))
    if registered_to:
        filters.append(User.created_at < datetime.combine(registered_to + timedelta(days=1), datetime.min.time(), UTC))

    total = db.scalar(select(func.count()).select_from(User).where(*filters)) or 0
    rows = db.execute(
        select(User, func.coalesce(apps.c.applications, 0), func.coalesce(resumes.c.resumes, 0))
        .outerjoin(apps, apps.c.user_id == User.id)
        .outerjoin(resumes, resumes.c.user_id == User.id)
        .where(*filters)
        .order_by(User.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {
        "items": [_user_row(user, applications, resume_count) for user, applications, resume_count in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def _user_row(user: User, applications: int, resumes: int) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "is_active": user.is_active,
        "created_at": user.created_at,
        "last_seen_at": user.last_seen_at,
        "applications": applications,
        "resumes": resumes,
    }


def _get_user(db: Session, user_id: uuid.UUID) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found")
    return user


def user_detail(db: Session, user_id: uuid.UUID) -> dict:
    user = _get_user(db, user_id)
    by_status = dict(db.execute(select(JobApplication.status, func.count()).where(JobApplication.user_id == user.id).group_by(JobApplication.status)).all())
    ai_calls, ai_tokens = db.execute(
        select(func.count(), func.coalesce(func.sum(AIUsageEvent.total_tokens), 0)).where(AIUsageEvent.user_id == user.id)
    ).one()
    return {
        **_user_row(user, sum(by_status.values()), _count(db, Resume, Resume.user_id == user.id)),
        "target_role": user.target_role,
        "applications_by_status": [{"status": s.value, "count": by_status.get(s, 0)} for s in ApplicationStatus],
        "companies": _count(db, Company, Company.user_id == user.id),
        "interviews": _count(db, Interview, Interview.user_id == user.id),
        "upcoming_interviews": _count(db, Interview, Interview.user_id == user.id, Interview.status == InterviewStatus.SCHEDULED, Interview.scheduled_at >= _now()),
        "chat_sessions": _count(db, ChatSession, ChatSession.user_id == user.id),
        "ai_requests": ai_calls,
        "ai_tokens": ai_tokens,
        "last_application_at": db.scalar(select(func.max(JobApplication.created_at)).where(JobApplication.user_id == user.id)),
    }


def _active_admins(db: Session) -> int:
    return _count(db, User, User.role == "admin", User.is_active.is_(True))


def set_user_active(db: Session, admin: User, user_id: uuid.UUID, is_active: bool) -> dict:
    user = _get_user(db, user_id)
    if user.id == admin.id:
        raise ForbiddenError("You can't deactivate your own account.")
    if not is_active and user.is_admin and _active_admins(db) <= 1:
        raise ForbiddenError("At least one active administrator is required.")
    if user.is_active != is_active:
        user.is_active = is_active
        if not is_active:
            user.token_version += 1  # signs them out everywhere, right now
        log_event(db, category="admin", event="user_activated" if is_active else "user_deactivated", message=f"{admin.full_name} {'activated' if is_active else 'deactivated'} an account", user_id=admin.id, details={"target_user_id": str(user.id)}, commit=False)
        db.commit()
    return user_detail(db, user.id)


def create_reset_link(db: Session, admin: User, user_id: uuid.UUID) -> dict:
    user = _get_user(db, user_id)
    if not user.is_active:
        raise ValidationAppError("Activate the account before sending a reset link.")
    link, expires_at = auth_service.create_reset_link(db, user, by_admin=True)
    log_event(db, category="admin", event="reset_link_created", message=f"{admin.full_name} created a password-reset link", user_id=admin.id, details={"target_user_id": str(user.id)})
    return {"reset_url": link, "expires_at": expires_at}


def delete_user(db: Session, admin: User, user_id: uuid.UUID, confirm_email: str) -> None:
    """Safeguards: typed e-mail must match, never yourself, never an administrator.
    Deleting removes the account and ALL its data (ON DELETE CASCADE); the audit log keeps
    only that an account was deleted, by whom, and its e-mail domain."""
    user = _get_user(db, user_id)
    if user.id == admin.id or user.is_admin:
        raise ForbiddenError("Administrator accounts can't be deleted here.")
    if confirm_email.strip().lower() != user.email.lower():
        raise ValidationAppError("The e-mail you typed doesn't match this account.")
    domain = user.email.split("@")[-1]
    db.delete(user)
    log_event(db, category="admin", level="warning", event="user_deleted", message=f"{admin.full_name} deleted an account (@{domain})", user_id=admin.id, commit=False)
    db.commit()


# ---------- platform overviews (aggregates only) ----------


def applications_overview(db: Session) -> dict:
    since = _now() - timedelta(weeks=12)
    by_status = dict(db.execute(select(JobApplication.status, func.count()).group_by(JobApplication.status)).all())
    total = sum(by_status.values())
    title = func.lower(func.trim(JobApplication.job_title))
    top_titles = db.execute(select(title, func.count()).group_by(title).order_by(func.count().desc()).limit(10)).all()
    by_mode = db.execute(select(JobApplication.work_mode, func.count()).group_by(JobApplication.work_mode)).all()
    week = cast(func.date_trunc("week", JobApplication.created_at), Date)
    weekly = db.execute(select(week, func.count()).where(JobApplication.created_at >= since).group_by(week).order_by(week)).all()
    users_with_apps = db.scalar(select(func.count(func.distinct(JobApplication.user_id)))) or 0
    job_seekers = _count(db, User, User.role == "user")
    interviews = _count(db, Interview)
    return {
        "total": total,
        "by_status": [{"status": s.value, "count": by_status.get(s, 0)} for s in ApplicationStatus],
        "top_job_titles": [{"title": t.title(), "count": c} for t, c in top_titles],
        "by_work_mode": [{"work_mode": m.value if m else "not_specified", "count": c} for m, c in by_mode],
        "weekly": [{"week": w.isoformat(), "count": c} for w, c in weekly],
        "engagement": {
            "users_with_applications": users_with_apps,
            "job_seekers": job_seekers,
            "share_of_users_tracking": round(users_with_apps / job_seekers, 4) if job_seekers else None,
            "average_per_tracking_user": round(total / users_with_apps, 1) if users_with_apps else 0,
            "interviews_logged": interviews,
            "interview_rate": round(sum(by_status.get(s, 0) for s in (ApplicationStatus.INTERVIEW, ApplicationStatus.OFFER)) / total, 4) if total else None,
            "offer_rate": round(by_status.get(ApplicationStatus.OFFER, 0) / total, 4) if total else None,
        },
    }


def resumes_overview(db: Session) -> dict:
    since = _now() - timedelta(weeks=12)
    total, total_bytes, avg_pages = db.execute(
        select(func.count(), func.coalesce(func.sum(Resume.file_size_bytes), 0), cast(func.avg(Resume.page_count), Integer))
    ).one()
    users_with = db.scalar(select(func.count(func.distinct(Resume.user_id)))) or 0
    week = cast(func.date_trunc("week", Resume.created_at), Date)
    weekly = db.execute(select(week, func.count()).where(Resume.created_at >= since).group_by(week).order_by(week)).all()
    types = db.execute(select(Resume.content_type, func.count()).group_by(Resume.content_type)).all()
    indexed = db.scalar(select(func.count(func.distinct(DocumentChunk.source_id))).where(DocumentChunk.source_type == DocumentSourceType.RESUME)) or 0
    return {
        "total": total,
        "users_with_resumes": users_with,
        "average_per_user": round(total / users_with, 1) if users_with else 0,
        "total_storage_bytes": total_bytes,
        "average_pages": avg_pages,
        "indexed_for_ai": indexed,
        "by_type": [{"content_type": t, "count": c} for t, c in types],
        "weekly_uploads": [{"week": w.isoformat(), "count": c} for w, c in weekly],
    }


def ai_usage(db: Session, days: int) -> dict:
    summary = monitoring.usage_summary(db, None, days, platform_service.ai_daily_token_limit(db))
    since = _now() - timedelta(days=days)
    top = db.execute(
        select(User.full_name, User.email, func.count(), func.coalesce(func.sum(AIUsageEvent.total_tokens), 0))
        .join(User, User.id == AIUsageEvent.user_id)
        .where(AIUsageEvent.created_at >= since)
        .group_by(User.id)
        .order_by(func.coalesce(func.sum(AIUsageEvent.total_tokens), 0).desc())
        .limit(10)
    ).all()
    summary["top_users"] = [{"full_name": n, "email": e, "calls": c, "total_tokens": t} for n, e, c, t in top]
    summary["models"] = {"main": get_settings().GEMINI_MODEL, "backup": get_settings().GEMINI_FALLBACK_MODEL, "embedding": get_settings().GEMINI_EMBEDDING_MODEL}
    return summary


# ---------- system status ----------


def _timed(check):
    started = time.perf_counter()
    try:
        ok, detail = check()
    except Exception as exc:  # a check must never crash the page
        ok, detail = False, type(exc).__name__
    return {"ok": ok, "detail": detail, "latency_ms": round((time.perf_counter() - started) * 1000)}


def system_status(db: Session) -> dict:
    settings = get_settings()
    now = _now()
    hour_ago = now - timedelta(hours=1)
    day_ago = now - timedelta(days=1)

    def database():
        db.execute(text("SELECT 1"))
        return True, "Connected"

    def pgvector():
        version = db.scalar(text("SELECT extversion FROM pg_extension WHERE extname = 'vector'"))
        return bool(version), f"pgvector {version}" if version else "Not installed: semantic search is off"

    def auth():
        from app.core.security import create_access_token, decode_token_claims

        token, _ = create_access_token(uuid.uuid4())
        ok = decode_token_claims(token) is not None
        strong = settings.JWT_SECRET_KEY != "dev-only-insecure-secret-change-me" and len(settings.JWT_SECRET_KEY) >= 32
        return ok and (strong or not settings.is_production), "Tokens sign and verify" + ("" if strong else " (development secret in use)")

    def ai():
        if not settings.GEMINI_API_KEY:
            return False, "Not configured"
        if not settings.gemini_key_valid:
            return False, "API key is malformed"
        calls, failed = db.execute(select(func.count(), func.count().filter(AIUsageEvent.success.is_(False))).where(AIUsageEvent.created_at >= day_ago)).one()
        if not platform_service.get_setting(db, "ai_features_enabled"):
            return True, "Configured, paused in Platform settings"
        return (calls == 0 or failed < calls), f"{calls} calls in 24 h, {failed} failed" if calls else "Configured, no calls in 24 h"

    def frontend():
        response = httpx.get(settings.FRONTEND_URL, timeout=4, follow_redirects=True)
        return response.status_code < 400, f"HTTP {response.status_code} from {settings.FRONTEND_URL}"

    def email():
        from app.services.email_service import email_enabled

        return True, "Configured (password-reset e-mails on)" if email_enabled() else "Not configured: admins create reset links"

    requests_hour, errors_hour, p50, p95 = db.execute(
        select(
            func.count(),
            func.count().filter(RequestLog.status_code >= 500),
            cast(func.percentile_cont(0.5).within_group(RequestLog.duration_ms), Integer),
            cast(func.percentile_cont(0.95).within_group(RequestLog.duration_ms), Integer),
        ).where(RequestLog.created_at >= hour_ago)
    ).one()
    last_ok_ai = db.scalar(select(func.max(AIUsageEvent.created_at)).where(AIUsageEvent.success.is_(True)))
    checks = {
        "backend": {"ok": True, "detail": f"FastAPI ({settings.ENVIRONMENT})", "latency_ms": 0},
        "database": _timed(database),
        "pgvector": _timed(pgvector),
        "authentication": _timed(auth),
        "ai_service": _timed(ai),
        "frontend": _timed(frontend),
        "email": _timed(email),
    }
    return {
        "checked_at": now,
        "overall": "ok" if all(checks[k]["ok"] for k in ("database", "authentication")) and checks["ai_service"]["ok"] else "degraded",
        "checks": checks,
        "last_hour": {
            "requests": requests_hour,
            "server_errors": errors_hour,
            "error_rate": round(errors_hour / requests_hour, 4) if requests_hour else None,
            "p50_ms": p50,
            "p95_ms": p95,
        },
        "last_successful_ai_call": last_ok_ai,
    }


# ---------- API monitoring ----------


def api_monitoring(db: Session, hours: int) -> dict:
    since = _now() - timedelta(hours=hours)
    window = RequestLog.created_at >= since
    rows = db.execute(
        select(
            RequestLog.method,
            RequestLog.route,
            func.count(),
            cast(func.avg(RequestLog.duration_ms), Integer),
            cast(func.percentile_cont(0.95).within_group(RequestLog.duration_ms), Integer),
            func.count().filter(RequestLog.status_code.between(400, 499)),
            func.count().filter(RequestLog.status_code >= 500),
        )
        .where(window)
        .group_by(RequestLog.method, RequestLog.route)
        .order_by(func.count().desc())
    ).all()
    codes = db.execute(select(RequestLog.status_code, func.count()).where(window).group_by(RequestLog.status_code).order_by(RequestLog.status_code)).all()
    bucket = func.date_trunc("hour", RequestLog.created_at)
    timeline = db.execute(
        select(bucket, func.count(), func.count().filter(RequestLog.status_code >= 500), cast(func.avg(RequestLog.duration_ms), Integer))
        .where(window)
        .group_by(bucket)
        .order_by(bucket)
    ).all()
    total = sum(r[2] for r in rows)
    server_errors = sum(r[6] for r in rows)
    return {
        "hours": hours,
        "totals": {
            "requests": total,
            "client_errors": sum(r[5] for r in rows),
            "server_errors": server_errors,
            "availability": round(1 - server_errors / total, 4) if total else None,
        },
        "endpoints": [
            {"method": m, "route": r, "requests": c, "avg_ms": avg, "p95_ms": p95, "client_errors": e4, "server_errors": e5, "availability": round(1 - e5 / c, 4)}
            for m, r, c, avg, p95, e4, e5 in rows
        ],
        "status_codes": [{"status_code": code, "count": count} for code, count in codes],
        "timeline": [{"hour": h.isoformat(), "requests": c, "server_errors": e, "avg_ms": a} for h, c, e, a in timeline],
    }


# ---------- database monitoring ----------

OUR_TABLES = (
    "users", "user_profiles", "companies", "job_applications", "interviews", "reminders", "resumes",
    "ai_analyses", "chat_sessions", "chat_messages", "document_chunks", "ai_usage_events",
    "agent_actions", "request_logs", "system_logs", "platform_settings", "password_reset_tokens",
)


def database_monitoring(db: Session) -> dict:
    started = time.perf_counter()
    db.execute(text("SELECT 1"))
    latency = round((time.perf_counter() - started) * 1000, 1)
    version = db.scalar(text("SHOW server_version"))
    size = db.scalar(text("SELECT pg_database_size(current_database())"))
    tables = db.execute(
        text(
            "SELECT relname, n_live_tup, pg_total_relation_size(relid) FROM pg_stat_user_tables "
            "WHERE relname = ANY(:names) AND schemaname = ANY(current_schemas(false)) ORDER BY pg_total_relation_size(relid) DESC"
        ),
        {"names": list(OUR_TABLES)},
    ).all()
    connections = db.execute(
        text("SELECT state, count(*) FROM pg_stat_activity WHERE datname = current_database() GROUP BY state")
    ).all()
    slow = None
    try:
        with db.begin_nested():
            slow = [
                {"query": q[:160], "calls": c, "mean_ms": round(m, 1)}
                for q, c, m in db.execute(
                    text("SELECT query, calls, mean_exec_time FROM pg_stat_statements WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database()) ORDER BY mean_exec_time DESC LIMIT 5")
                ).all()
            ]
    except Exception:
        slow = None  # pg_stat_statements isn't enabled on this database
    pool = engine.pool
    return {
        "connected": True,
        "latency_ms": latency,
        "server_version": version,
        "database_size_bytes": size,
        "tables": [{"name": n, "rows": r, "size_bytes": s} for n, r, s in tables],
        "connections": [{"state": state or "other", "count": count} for state, count in connections],
        "pool": {
            "size": getattr(pool, "size", lambda: None)(),
            "checked_out": getattr(pool, "checkedout", lambda: None)(),
            "overflow": getattr(pool, "overflow", lambda: None)(),
            "status": pool.status(),
        },
        "slow_queries": slow,
    }


# ---------- error logs ----------


def _log_row(row: SystemLog) -> dict:
    return {"id": f"s{row.id}", "created_at": row.created_at, "category": row.category, "level": row.level, "event": row.event, "message": row.message, "route": row.route}


def logs(db: Session, *, category: str | None, level: str | None, search: str | None, page: int, page_size: int) -> dict:
    """System logs (auth, app, admin), failed AI calls (ai) and 5xx responses (api), newest first."""
    wanted = int(page * page_size)
    sources = []
    if category in (None, "", "auth", "app", "admin"):
        q = select(SystemLog).order_by(SystemLog.created_at.desc())
        if category:
            q = q.where(SystemLog.category == category)
        if level:
            q = q.where(SystemLog.level == level)
        if search:
            q = q.where(or_(SystemLog.message.ilike(f"%{search}%"), SystemLog.event.ilike(f"%{search}%")))
        sources.append(([_log_row(r) for r in db.scalars(q.limit(wanted))], db.scalar(select(func.count()).select_from(q.order_by(None).subquery()))))
    if category in (None, "", "ai") and level in (None, "", "error"):
        q = select(AIUsageEvent).where(AIUsageEvent.success.is_(False)).order_by(AIUsageEvent.created_at.desc())
        if search:
            q = q.where(or_(AIUsageEvent.error_code.ilike(f"%{search}%"), AIUsageEvent.endpoint.ilike(f"%{search}%")))
        rows = [
            {"id": f"a{r.id}", "created_at": r.created_at, "category": "ai", "level": "error", "event": "ai_call_failed", "message": f"{r.error_code or 'Error'} ({r.model}, {r.operation})", "route": r.endpoint}
            for r in db.scalars(q.limit(wanted))
        ]
        sources.append((rows, db.scalar(select(func.count()).select_from(q.order_by(None).subquery()))))
    if category in (None, "", "api") and level in (None, "", "error"):
        q = select(RequestLog).where(RequestLog.status_code >= 500).order_by(RequestLog.created_at.desc())
        if search:
            q = q.where(RequestLog.route.ilike(f"%{search}%"))
        rows = [
            {"id": f"r{r.id}", "created_at": r.created_at, "category": "api", "level": "error", "event": f"http_{r.status_code}", "message": f"{r.method} answered {r.status_code} in {r.duration_ms} ms", "route": r.route}
            for r in db.scalars(q.limit(wanted))
        ]
        sources.append((rows, db.scalar(select(func.count()).select_from(q.order_by(None).subquery()))))
    merged = sorted((row for rows, _ in sources for row in rows), key=lambda r: r["created_at"], reverse=True)
    return {"items": merged[(page - 1) * page_size : page * page_size], "total": sum(total or 0 for _, total in sources), "page": page, "page_size": page_size}


# ---------- reports ----------


def reports(db: Session, days: int) -> dict:
    since = _now() - timedelta(days=days)
    previous = since - timedelta(days=days)

    def period(model, column, *where):
        return {"current": _count(db, model, column >= since, *where), "previous": _count(db, model, column >= previous, column < since, *where)}

    return {
        "days": days,
        "new_users": period(User, User.created_at, User.role == "user"),
        "new_applications": period(JobApplication, JobApplication.created_at),
        "new_resumes": period(Resume, Resume.created_at),
        "interviews_scheduled": period(Interview, Interview.created_at),
        "ai_requests": period(AIUsageEvent, AIUsageEvent.created_at),
        "server_errors": period(RequestLog, RequestLog.created_at, RequestLog.status_code >= 500),
        "applications": applications_overview(db),
    }


def export_csv(db: Session, kind: str) -> tuple[str, str]:
    """(filename, csv text). Users: account facts and counts only. Applications/AI: aggregates."""
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    if kind == "users":
        writer.writerow(["full_name", "email", "role", "status", "registered", "last_seen", "applications", "resumes"])
        page, total = 1, None
        while total is None or (page - 1) * 500 < total:
            data = list_users(db, search=None, status=None, role=None, registered_from=None, registered_to=None, page=page, page_size=500)
            total = data["total"]
            for u in data["items"]:
                writer.writerow([u["full_name"], u["email"], u["role"], "active" if u["is_active"] else "inactive", u["created_at"].date(), u["last_seen_at"].date() if u["last_seen_at"] else "", u["applications"], u["resumes"]])
            page += 1
    elif kind == "applications":
        overview = applications_overview(db)
        writer.writerow(["status", "applications"])
        writer.writerows([row["status"], row["count"]] for row in overview["by_status"])
        writer.writerow([])
        writer.writerow(["week", "applications created"])
        writer.writerows([row["week"], row["count"]] for row in overview["weekly"])
    elif kind == "ai":
        writer.writerow(["date", "ai_calls", "total_tokens"])
        writer.writerows([row["date"], row["calls"], row["total_tokens"]] for row in monitoring.usage_summary(db, None, 90, 0)["daily"])
    else:
        raise ValidationAppError("Unknown report. Use users, applications or ai.")
    return f"applymate-{kind}-{_now().date().isoformat()}.csv", buffer.getvalue()


# ---------- settings ----------


def settings_view(db: Session) -> dict:
    """Editable platform settings, plus read-only facts about the configuration (never secrets)."""
    from app.services.email_service import email_enabled

    s = get_settings()
    return {
        "settings": platform_service.all_settings(db),
        "configuration": {
            "environment": s.ENVIRONMENT,
            "ai_configured": bool(s.GEMINI_API_KEY and s.gemini_key_valid),
            "ai_model": s.GEMINI_MODEL,
            "ai_backup_model": s.GEMINI_FALLBACK_MODEL,
            "embedding_model": s.GEMINI_EMBEDDING_MODEL,
            "default_daily_token_limit": s.AI_DAILY_TOKEN_LIMIT_PER_USER,
            "ai_rate_limit_per_minute": s.AI_RATE_LIMIT_PER_MINUTE,
            "email_configured": email_enabled(),
            "user_session_minutes": s.ACCESS_TOKEN_EXPIRE_MINUTES,
            "remember_me_days": s.REMEMBER_ME_EXPIRE_DAYS,
            "admin_session_minutes": s.ADMIN_TOKEN_EXPIRE_MINUTES,
            "log_retention_days": s.LOG_RETENTION_DAYS,
        },
    }


def update_settings(db: Session, admin: User, changes: dict) -> dict:
    platform_service.update_settings(db, changes, admin.id)
    log_event(db, category="admin", event="settings_changed", message=f"{admin.full_name} changed: {', '.join(sorted(changes)) or 'nothing'}", user_id=admin.id)
    return settings_view(db)

