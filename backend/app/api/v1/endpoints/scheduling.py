"""Interviews, reminders and calendar endpoints."""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentUser, DbSession
from app.models.enums import InterviewStatus
from app.schemas.common import Page, Pagination
from app.schemas.scheduling import (
    CalendarEvent,
    InterviewInput,
    InterviewRead,
    InterviewStatusUpdate,
    ReminderDoneUpdate,
    ReminderInput,
    ReminderRead,
)
from app.services import scheduling_service as service

interviews = APIRouter(prefix="/interviews", tags=["Interviews"])
reminders = APIRouter(prefix="/reminders", tags=["Reminders"])
calendar = APIRouter(prefix="/calendar", tags=["Calendar"])


# ---------- interviews ----------


@interviews.get("", response_model=Page[InterviewRead])
def list_interviews(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    application_id: uuid.UUID | None = None,
    status_filter: Annotated[InterviewStatus | None, Query(alias="status")] = None,
    start: datetime | None = None,
    end: datetime | None = None,
):
    items, total = service.list_interviews(db, user, pagination, application_id=application_id, status=status_filter, start=start, end=end)
    return Page[InterviewRead].build(items, total, pagination)


@interviews.post("", response_model=InterviewRead, status_code=status.HTTP_201_CREATED)
def create_interview(data: InterviewInput, user: CurrentUser, db: DbSession):
    return service.create_interview(db, user, data)


@interviews.put("/{interview_id}", response_model=InterviewRead)
def update_interview(interview_id: uuid.UUID, data: InterviewInput, user: CurrentUser, db: DbSession):
    return service.update_interview(db, user, interview_id, data)


@interviews.patch("/{interview_id}/status", response_model=InterviewRead)
def set_interview_status(interview_id: uuid.UUID, data: InterviewStatusUpdate, user: CurrentUser, db: DbSession):
    return service.set_interview_status(db, user, interview_id, data.status)


@interviews.delete("/{interview_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_interview(interview_id: uuid.UUID, user: CurrentUser, db: DbSession):
    service.delete_interview(db, user, interview_id)


# ---------- reminders ----------


@reminders.get("", response_model=Page[ReminderRead])
def list_reminders(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    is_done: bool | None = None,
    start: datetime | None = None,
    end: datetime | None = None,
):
    items, total = service.list_reminders(db, user, pagination, is_done=is_done, start=start, end=end)
    return Page[ReminderRead].build(items, total, pagination)


@reminders.post("", response_model=ReminderRead, status_code=status.HTTP_201_CREATED)
def create_reminder(data: ReminderInput, user: CurrentUser, db: DbSession):
    return service.create_reminder(db, user, data)


@reminders.put("/{reminder_id}", response_model=ReminderRead)
def update_reminder(reminder_id: uuid.UUID, data: ReminderInput, user: CurrentUser, db: DbSession):
    return service.update_reminder(db, user, reminder_id, data)


@reminders.patch("/{reminder_id}/done", response_model=ReminderRead)
def set_reminder_done(reminder_id: uuid.UUID, data: ReminderDoneUpdate, user: CurrentUser, db: DbSession):
    return service.set_reminder_done(db, user, reminder_id, data.is_done)


@reminders.delete("/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reminder(reminder_id: uuid.UUID, user: CurrentUser, db: DbSession):
    service.delete_reminder(db, user, reminder_id)


# ---------- calendar ----------


@calendar.get("/events", response_model=list[CalendarEvent])
def calendar_events(start: datetime, end: datetime, user: CurrentUser, db: DbSession):
    """Example: /calendar/events?start=2026-12-01T00:00:00%2B05:30&end=2027-01-01T00:00:00%2B05:30"""
    return service.calendar_events(db, user, start, end)
