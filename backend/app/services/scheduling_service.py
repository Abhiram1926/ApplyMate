"""Interviews, reminders and the combined calendar feed. All scoped to the current user."""

import uuid
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ValidationAppError
from app.models import Interview, JobApplication, Reminder, User
from app.models.enums import InterviewStatus
from app.schemas.common import PaginationParams
from app.schemas.scheduling import (
    CalendarEvent,
    InterviewInput,
    InterviewRead,
    ReminderInput,
    ReminderRead,
    application_ref,
)
from app.services.ownership import get_owned

MAX_CALENDAR_RANGE = timedelta(days=120)


# ---------- response builders (attach the small application reference) ----------


def interview_read(interview: Interview) -> InterviewRead:
    return InterviewRead(
        **{field: getattr(interview, field) for field in InterviewRead.model_fields if field != "application"},
        application=application_ref(interview.application),
    )


def reminder_read(reminder: Reminder) -> ReminderRead:
    return ReminderRead(
        **{field: getattr(reminder, field) for field in ReminderRead.model_fields if field != "application"},
        application=application_ref(reminder.application),
    )


# ---------- interviews ----------


def list_interviews(
    db: Session,
    user: User,
    params: PaginationParams,
    *,
    application_id: uuid.UUID | None = None,
    status: InterviewStatus | None = None,
    start: datetime | None = None,
    end: datetime | None = None,
):
    query = select(Interview).where(Interview.user_id == user.id)
    if application_id:
        query = query.where(Interview.application_id == application_id)
    if status:
        query = query.where(Interview.status == status)
    if start:
        query = query.where(Interview.scheduled_at >= start)
    if end:
        query = query.where(Interview.scheduled_at < end)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = db.scalars(query.order_by(Interview.scheduled_at.asc()).offset(params.offset).limit(params.page_size)).unique().all()
    return [interview_read(item) for item in items], total


def create_interview(db: Session, user: User, data: InterviewInput) -> InterviewRead:
    get_owned(db, JobApplication, data.application_id, user, "Application")  # can only attach to YOUR application
    interview = Interview(user_id=user.id, **data.model_dump())
    db.add(interview)
    db.commit()
    db.refresh(interview)
    return interview_read(interview)


def update_interview(db: Session, user: User, interview_id: uuid.UUID, data: InterviewInput) -> InterviewRead:
    interview = get_owned(db, Interview, interview_id, user, "Interview")
    get_owned(db, JobApplication, data.application_id, user, "Application")
    for field, value in data.model_dump().items():
        setattr(interview, field, value)
    db.commit()
    db.refresh(interview)
    return interview_read(interview)


def set_interview_status(db: Session, user: User, interview_id: uuid.UUID, status: InterviewStatus) -> InterviewRead:
    interview = get_owned(db, Interview, interview_id, user, "Interview")
    interview.status = status
    db.commit()
    db.refresh(interview)
    return interview_read(interview)


def delete_interview(db: Session, user: User, interview_id: uuid.UUID) -> None:
    db.delete(get_owned(db, Interview, interview_id, user, "Interview"))
    db.commit()


# ---------- reminders ----------


def list_reminders(db: Session, user: User, params: PaginationParams, *, is_done: bool | None = None, start=None, end=None):
    query = select(Reminder).where(Reminder.user_id == user.id)
    if is_done is not None:
        query = query.where(Reminder.is_done.is_(is_done))
    if start:
        query = query.where(Reminder.due_at >= start)
    if end:
        query = query.where(Reminder.due_at < end)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = db.scalars(query.order_by(Reminder.due_at.asc()).offset(params.offset).limit(params.page_size)).unique().all()
    return [reminder_read(item) for item in items], total


def _check_application(db: Session, user: User, application_id: uuid.UUID | None) -> None:
    if application_id:
        get_owned(db, JobApplication, application_id, user, "Application")


def create_reminder(db: Session, user: User, data: ReminderInput) -> ReminderRead:
    _check_application(db, user, data.application_id)
    reminder = Reminder(user_id=user.id, **data.model_dump())
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder_read(reminder)


def update_reminder(db: Session, user: User, reminder_id: uuid.UUID, data: ReminderInput) -> ReminderRead:
    reminder = get_owned(db, Reminder, reminder_id, user, "Reminder")
    _check_application(db, user, data.application_id)
    for field, value in data.model_dump().items():
        setattr(reminder, field, value)
    db.commit()
    db.refresh(reminder)
    return reminder_read(reminder)


def set_reminder_done(db: Session, user: User, reminder_id: uuid.UUID, is_done: bool) -> ReminderRead:
    reminder = get_owned(db, Reminder, reminder_id, user, "Reminder")
    reminder.is_done = is_done
    db.commit()
    db.refresh(reminder)
    return reminder_read(reminder)


def delete_reminder(db: Session, user: User, reminder_id: uuid.UUID) -> None:
    db.delete(get_owned(db, Reminder, reminder_id, user, "Reminder"))
    db.commit()


# ---------- calendar ----------


def calendar_events(db: Session, user: User, start: datetime, end: datetime) -> list[CalendarEvent]:
    """Interviews + reminders + application follow-up dates between start and end."""
    if start.tzinfo is None or end.tzinfo is None:
        raise ValidationAppError("start and end must include a timezone offset")
    if end <= start:
        raise ValidationAppError("end must be after start")
    if end - start > MAX_CALENDAR_RANGE:
        raise ValidationAppError("The calendar range can be at most 120 days")

    events: list[CalendarEvent] = []
    interviews = db.scalars(
        select(Interview).where(Interview.user_id == user.id, Interview.scheduled_at >= start, Interview.scheduled_at < end)
    ).unique().all()
    for interview in interviews:
        events.append(
            CalendarEvent(
                id=f"interview:{interview.id}",
                type="interview",
                title=f"{interview.round_name}: {interview.application.job_title} @ {interview.application.company.name}",
                start=interview.scheduled_at,
                duration_minutes=interview.duration_minutes,
                status=interview.status,
                application_id=interview.application_id,
                link=interview.meeting_link,
            )
        )

    reminders = db.scalars(select(Reminder).where(Reminder.user_id == user.id, Reminder.due_at >= start, Reminder.due_at < end)).unique().all()
    for reminder in reminders:
        events.append(
            CalendarEvent(
                id=f"reminder:{reminder.id}",
                type="reminder",
                title=reminder.title,
                start=reminder.due_at,
                status="done" if reminder.is_done else "open",
                application_id=reminder.application_id,
            )
        )

    # Follow-up dates are calendar DATES (no time). Include those whose day overlaps the range.
    first_day: date = start.date()
    last_day: date = end.date()
    follow_ups = db.scalars(
        select(JobApplication).where(
            JobApplication.user_id == user.id,
            JobApplication.follow_up_on >= first_day,
            JobApplication.follow_up_on <= last_day,
        )
    ).unique().all()
    for application in follow_ups:
        events.append(
            CalendarEvent(
                id=f"follow_up:{application.id}",
                type="follow_up",
                title=f"Follow up: {application.job_title} @ {application.company.name}",
                date=application.follow_up_on,
                status=application.status,
                application_id=application.id,
            )
        )

    def sort_key(event: CalendarEvent):
        moment = event.start or datetime.combine(event.date, datetime.min.time(), tzinfo=start.tzinfo)
        return moment

    return sorted(events, key=sort_key)
