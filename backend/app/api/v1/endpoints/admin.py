"""Administrator portal API: /api/v1/admin/...

EVERY route here requires an administrator signed in through the admin login. The check is a
router-level dependency (`get_current_admin`), so a new endpoint can't forget it, and
test_admin.py sweeps every admin route with a job-seeker token expecting 403.
"""

import uuid
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response, status
from pydantic import BaseModel, Field

from app.api.deps import CurrentAdmin, DbSession, get_current_admin
from app.services import admin_service

router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(get_current_admin)])


class UserStatusUpdate(BaseModel):
    is_active: bool


class DeleteUserRequest(BaseModel):
    confirm_email: str = Field(min_length=3, max_length=320)


class SettingsUpdate(BaseModel):
    registration_open: bool | None = None
    ai_features_enabled: bool | None = None
    ai_daily_token_limit_per_user: int | None = Field(default=None, ge=0, le=10_000_000)
    reset_ai_daily_token_limit: bool = False  # true = go back to the server default
    user_announcement: str | None = Field(default=None, max_length=500)


@router.get("/dashboard")
def dashboard(db: DbSession):
    return admin_service.dashboard(db)


# ---------- users ----------


@router.get("/users")
def list_users(
    db: DbSession,
    search: Annotated[str | None, Query(max_length=120)] = None,
    status_filter: Annotated[Literal["active", "inactive"] | None, Query(alias="status")] = None,
    role: Literal["user", "admin"] | None = None,
    registered_from: date | None = None,
    registered_to: date | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    return admin_service.list_users(
        db, search=search, status=status_filter, role=role, registered_from=registered_from, registered_to=registered_to, page=page, page_size=page_size
    )


@router.get("/users/{user_id}")
def user_detail(user_id: uuid.UUID, db: DbSession):
    return admin_service.user_detail(db, user_id)


@router.patch("/users/{user_id}/status")
def set_user_status(user_id: uuid.UUID, data: UserStatusUpdate, admin: CurrentAdmin, db: DbSession):
    """Activate or deactivate. Deactivating signs the user out everywhere immediately."""
    return admin_service.set_user_active(db, admin, user_id, data.is_active)


@router.post("/users/{user_id}/reset-link")
def create_reset_link(user_id: uuid.UUID, admin: CurrentAdmin, db: DbSession):
    """A one-time password-reset link (30 minutes) to give to the user."""
    return admin_service.create_reset_link(db, admin, user_id)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: uuid.UUID, data: DeleteUserRequest, admin: CurrentAdmin, db: DbSession):
    """Permanently delete a job-seeker account and all its data. The typed e-mail must match."""
    admin_service.delete_user(db, admin, user_id, data.confirm_email)


# ---------- overviews ----------


@router.get("/applications")
def applications_overview(db: DbSession):
    return admin_service.applications_overview(db)


@router.get("/resumes")
def resumes_overview(db: DbSession):
    return admin_service.resumes_overview(db)


@router.get("/ai-usage")
def ai_usage(db: DbSession, days: Annotated[int, Query(ge=1, le=90)] = 30):
    return admin_service.ai_usage(db, days)


# ---------- monitoring ----------


@router.get("/system-status")
def system_status(db: DbSession):
    return admin_service.system_status(db)


@router.get("/api-monitoring")
def api_monitoring(db: DbSession, hours: Annotated[int, Query(ge=1, le=720)] = 24):
    return admin_service.api_monitoring(db, hours)


@router.get("/database")
def database_monitoring(db: DbSession):
    return admin_service.database_monitoring(db)


@router.get("/logs")
def logs(
    db: DbSession,
    category: Literal["auth", "api", "ai", "app", "admin"] | None = None,
    level: Literal["info", "warning", "error"] | None = None,
    search: Annotated[str | None, Query(max_length=120)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
):
    return admin_service.logs(db, category=category, level=level, search=search, page=page, page_size=page_size)


# ---------- reports ----------


@router.get("/reports")
def reports(db: DbSession, days: Annotated[int, Query(ge=1, le=365)] = 30):
    return admin_service.reports(db, days)


@router.get("/reports/export")
def export_report(db: DbSession, kind: Literal["users", "applications", "ai"]):
    filename, content = admin_service.export_csv(db, kind)
    return Response(content, media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{filename}"'})


# ---------- settings ----------


@router.get("/settings")
def get_settings_view(db: DbSession):
    return admin_service.settings_view(db)


@router.put("/settings")
def update_settings(data: SettingsUpdate, admin: CurrentAdmin, db: DbSession):
    changes = data.model_dump(exclude_unset=True, exclude={"reset_ai_daily_token_limit"})
    changes = {key: value for key, value in changes.items() if value is not None or key == "user_announcement"}
    if data.reset_ai_daily_token_limit:
        changes["ai_daily_token_limit_per_user"] = None
    if "user_announcement" in changes:
        changes["user_announcement"] = (changes["user_announcement"] or "").strip()
    return admin_service.update_settings(db, admin, changes)
