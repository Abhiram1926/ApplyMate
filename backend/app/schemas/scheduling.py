"""Interviews, reminders and calendar events.

TIMEZONES: every datetime the API accepts must include a timezone offset, e.g.
"2026-12-05T10:30:00+05:30" or "...Z". A "naive" time like "2026-12-05T10:30" is
ambiguous (10:30 where?), so we reject it. PostgreSQL stores the exact instant (UTC).
"""

import uuid
from datetime import date as DateType  # renamed: a field below is called `date`
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.models.enums import ApplicationStatus, InterviewMode, InterviewStatus
from app.schemas.common import CleanInput, ORMModel, validate_http_url


def require_timezone(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("Include a timezone offset, e.g. 2026-12-05T10:30:00+05:30")
    return value


class ApplicationRef(ORMModel):
    id: uuid.UUID
    job_title: str
    status: ApplicationStatus
    company_name: str


def application_ref(application) -> ApplicationRef | None:
    if application is None:
        return None
    return ApplicationRef(id=application.id, job_title=application.job_title, status=application.status, company_name=application.company.name)


# ---------- interviews ----------


class InterviewInput(CleanInput):
    application_id: uuid.UUID
    round_name: str = Field(min_length=1, max_length=120)
    scheduled_at: datetime
    duration_minutes: int = Field(default=60, ge=5, le=600)
    mode: InterviewMode = InterviewMode.VIDEO
    meeting_link: str | None = Field(default=None, max_length=1000)
    location: str | None = Field(default=None, max_length=300)
    interviewer_name: str | None = Field(default=None, max_length=120)
    interviewer_email: EmailStr | None = None
    status: InterviewStatus = InterviewStatus.SCHEDULED
    notes: str | None = Field(default=None, max_length=5000)

    _tz = field_validator("scheduled_at")(require_timezone)

    @field_validator("meeting_link")
    @classmethod
    def check_link(cls, value):
        return validate_http_url(value)


class InterviewStatusUpdate(CleanInput):
    status: InterviewStatus


class InterviewRead(ORMModel):
    id: uuid.UUID
    application: ApplicationRef
    round_name: str
    scheduled_at: datetime
    duration_minutes: int
    mode: InterviewMode
    meeting_link: str | None
    location: str | None
    interviewer_name: str | None
    interviewer_email: str | None
    status: InterviewStatus
    notes: str | None
    created_at: datetime


# ---------- reminders ----------


class ReminderInput(CleanInput):
    title: str = Field(min_length=1, max_length=200)
    notes: str | None = Field(default=None, max_length=2000)
    due_at: datetime
    application_id: uuid.UUID | None = None
    is_done: bool = False

    _tz = field_validator("due_at")(require_timezone)


class ReminderDoneUpdate(BaseModel):
    is_done: bool


class ReminderRead(ORMModel):
    id: uuid.UUID
    title: str
    notes: str | None
    due_at: datetime
    is_done: bool
    application: ApplicationRef | None
    created_at: datetime


# ---------- calendar ----------


class CalendarEvent(BaseModel):
    """One item on the calendar, whatever its source."""

    id: str  # "<type>:<uuid>" so React keys are unique across types
    type: Literal["interview", "reminder", "follow_up"]
    title: str
    start: datetime | None = None  # timed events
    date: DateType | None = None  # all-day events (application follow-up dates)
    duration_minutes: int | None = None
    status: str | None = None
    application_id: uuid.UUID | None = None
    link: str | None = None
