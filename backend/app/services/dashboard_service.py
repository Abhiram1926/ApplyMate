"""Dashboard numbers and chart data, computed from the user's REAL rows with SQL aggregates.

"This month", "this week" etc. depend on the user's timezone (it can already be
December 1st in India while still November 30th in the USA), so the frontend
sends its IANA timezone name, e.g. ?tz=Asia/Kolkata.
"""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import Date, cast, func, select
from sqlalchemy.orm import Session

from app.core.errors import ValidationAppError
from app.models import AIAnalysis, Interview, JobApplication, Reminder, User
from app.models.enums import ApplicationStatus, InterviewStatus
from app.schemas.scheduling import application_ref

SUBMITTED = [s for s in ApplicationStatus if s != ApplicationStatus.WISHLIST]
RESPONDED = [ApplicationStatus.ASSESSMENT, ApplicationStatus.INTERVIEW, ApplicationStatus.OFFER, ApplicationStatus.REJECTED]
SHORTLISTED = [ApplicationStatus.ASSESSMENT, ApplicationStatus.INTERVIEW, ApplicationStatus.OFFER]


def resolve_timezone(name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(name or "UTC")
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise ValidationAppError(f"Unknown timezone: {name}") from exc


def _activity_date(timezone: ZoneInfo):
    """The day an application "happened": applied_on, or the local date it was created."""
    local_created = cast(func.timezone(timezone.key, JobApplication.created_at), Date)
    return func.coalesce(JobApplication.applied_on, local_created)


def summary(db: Session, user: User, timezone: ZoneInfo) -> dict:
    now_local = datetime.now(timezone)
    month_start = now_local.date().replace(day=1)
    activity = _activity_date(timezone)

    counts = dict(
        db.execute(select(JobApplication.status, func.count()).where(JobApplication.user_id == user.id).group_by(JobApplication.status)).all()
    )
    total = sum(counts.values())
    submitted = sum(counts.get(status, 0) for status in SUBMITTED)
    responded = sum(counts.get(status, 0) for status in RESPONDED)

    this_month = db.scalar(
        select(func.count()).select_from(JobApplication).where(JobApplication.user_id == user.id, activity >= month_start)
    )
    upcoming_interviews = db.scalar(
        select(func.count()).select_from(Interview).where(
            Interview.user_id == user.id, Interview.status == InterviewStatus.SCHEDULED, Interview.scheduled_at >= now_local
        )
    )

    return {
        "total_applications": total,
        "applications_this_month": this_month,
        "shortlisted": sum(counts.get(status, 0) for status in SHORTLISTED),
        "rejected": counts.get(ApplicationStatus.REJECTED, 0),
        "interviews_scheduled": upcoming_interviews,
        "offers": counts.get(ApplicationStatus.OFFER, 0),
        # Share of submitted applications (everything except Wishlist) that got ANY reply.
        "response_rate": round(100 * responded / submitted) if submitted else None,
        "response_rate_explained": f"{responded} of {submitted} submitted applications got a response (assessment, interview, offer or rejection).",
        "upcoming": upcoming_events(db, user, now_local),
        "recent_applications": recent_applications(db, user),
        "timezone": timezone.key,
    }


def upcoming_events(db: Session, user: User, now_local: datetime, limit: int = 6) -> list[dict]:
    interviews = db.scalars(
        select(Interview)
        .where(Interview.user_id == user.id, Interview.status == InterviewStatus.SCHEDULED, Interview.scheduled_at >= now_local)
        .order_by(Interview.scheduled_at)
        .limit(limit)
    ).unique().all()
    reminders = db.scalars(
        select(Reminder).where(Reminder.user_id == user.id, Reminder.is_done.is_(False)).order_by(Reminder.due_at).limit(limit)
    ).unique().all()
    follow_ups = db.scalars(
        select(JobApplication)
        .where(JobApplication.user_id == user.id, JobApplication.follow_up_on >= now_local.date(), JobApplication.status.not_in([ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN]))
        .order_by(JobApplication.follow_up_on)
        .limit(limit)
    ).unique().all()

    items = (
        [{"type": "interview", "id": str(i.id), "title": i.round_name, "at": i.scheduled_at.isoformat(), "all_day": False, "application": application_ref(i.application).model_dump(mode="json")} for i in interviews]
        + [{"type": "reminder", "id": str(r.id), "title": r.title, "at": r.due_at.isoformat(), "all_day": False, "overdue": r.due_at < now_local, "application": application_ref(r.application).model_dump(mode="json") if r.application else None} for r in reminders]
        + [{"type": "follow_up", "id": str(a.id), "title": "Follow up", "at": a.follow_up_on.isoformat(), "all_day": True, "application": application_ref(a).model_dump(mode="json")} for a in follow_ups]
    )

    def sort_key(item):
        if item["all_day"]:
            return datetime.combine(date.fromisoformat(item["at"]), datetime.min.time(), tzinfo=now_local.tzinfo)
        return datetime.fromisoformat(item["at"])

    return sorted(items, key=sort_key)[:limit]


def recent_applications(db: Session, user: User, limit: int = 5) -> list[dict]:
    rows = db.scalars(
        select(JobApplication).where(JobApplication.user_id == user.id).order_by(JobApplication.created_at.desc()).limit(limit)
    ).unique().all()
    return [
        {"id": str(a.id), "job_title": a.job_title, "company_name": a.company.name, "status": a.status, "work_mode": a.work_mode, "location": a.location, "applied_on": a.applied_on.isoformat() if a.applied_on else None}
        for a in rows
    ]


def analytics(db: Session, user: User, timezone: ZoneInfo, weeks: int = 12, months: int = 6) -> dict:
    today = datetime.now(timezone).date()
    activity = _activity_date(timezone)

    # ----- applications per week (Monday-based weeks) -----
    this_monday = today - timedelta(days=today.weekday())
    first_monday = this_monday - timedelta(weeks=weeks - 1)
    week_col = cast(func.date_trunc("week", activity), Date)
    weekly = dict(
        db.execute(
            select(week_col, func.count())
            .where(JobApplication.user_id == user.id, activity >= first_monday)
            .group_by(week_col)
        ).all()
    )
    # Fill weeks with no applications with 0, so the chart has no gaps.
    applications_over_time = [
        {"week_start": (first_monday + timedelta(weeks=i)).isoformat(), "applications": weekly.get(first_monday + timedelta(weeks=i), 0)}
        for i in range(weeks)
    ]

    # ----- status distribution (every status, including zeros) -----
    counts = dict(
        db.execute(select(JobApplication.status, func.count()).where(JobApplication.user_id == user.id).group_by(JobApplication.status)).all()
    )
    status_distribution = [{"status": status.value, "count": counts.get(status, 0)} for status in ApplicationStatus]

    # ----- monthly activity: applications, interviews, AI sessions -----
    month_starts = []
    cursor = today.replace(day=1)
    for _ in range(months):
        month_starts.append(cursor)
        cursor = (cursor - timedelta(days=1)).replace(day=1)
    month_starts.reverse()
    first_month = month_starts[0]

    def per_month(column, model, extra_where=()):
        month_col = cast(func.date_trunc("month", column), Date)
        return dict(
            db.execute(
                select(month_col, func.count()).where(model.user_id == user.id, column >= first_month, *extra_where).group_by(month_col)
            ).all()
        )

    apps_by_month = per_month(activity, JobApplication)
    interviews_by_month = per_month(cast(func.timezone(timezone.key, Interview.scheduled_at), Date), Interview)
    ai_by_month = per_month(cast(func.timezone(timezone.key, AIAnalysis.created_at), Date), AIAnalysis)
    monthly_activity = [
        {
            "month": month.isoformat(),
            "applications": apps_by_month.get(month, 0),
            "interviews": interviews_by_month.get(month, 0),
            "ai_sessions": ai_by_month.get(month, 0),
        }
        for month in month_starts
    ]

    return {
        "applications_over_time": applications_over_time,
        "status_distribution": status_distribution,
        "monthly_activity": monthly_activity,
        "timezone": timezone.key,
    }
