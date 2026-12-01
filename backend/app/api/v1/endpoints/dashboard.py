"""Dashboard endpoints: /api/v1/dashboard/..."""

from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, DbSession
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

Timezone = Annotated[str, Query(max_length=64, description="IANA timezone of the user, e.g. Asia/Kolkata")]


@router.get("/summary")
def dashboard_summary(user: CurrentUser, db: DbSession, tz: Timezone = "UTC"):
    return dashboard_service.summary(db, user, dashboard_service.resolve_timezone(tz))


@router.get("/analytics")
def dashboard_analytics(user: CurrentUser, db: DbSession, tz: Timezone = "UTC"):
    return dashboard_service.analytics(db, user, dashboard_service.resolve_timezone(tz))
