"""Job application endpoints: /api/v1/applications

Example list query:
  GET /api/v1/applications?search=react&status=applied&status=interview&sort=applied_on&direction=desc&page=1&page_size=20
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import AIUsageTracking, CurrentUser, DbSession, OptionalAIProvider
from app.models.enums import ApplicationStatus
from app.schemas.application import ApplicationInput, ApplicationRead, ApplicationSort, SortDirection, StatusUpdate
from app.schemas.common import Page, Pagination
from app.services import application_service
from app.services.ai import indexing_service

router = APIRouter(prefix="/applications", tags=["Applications"], dependencies=[AIUsageTracking])  # monitoring: records any AI calls


@router.get("", response_model=Page[ApplicationRead])
def list_applications(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    search: Annotated[str | None, Query(max_length=100, description="Matches title, company or location")] = None,
    status_filter: Annotated[list[ApplicationStatus] | None, Query(alias="status")] = None,
    company_id: uuid.UUID | None = None,
    sort: ApplicationSort = ApplicationSort.APPLIED_ON,
    direction: SortDirection = SortDirection.DESC,
):
    items, total = application_service.list_applications(
        db, user, pagination, search=search, statuses=status_filter, company_id=company_id, sort=sort, direction=direction
    )
    return Page[ApplicationRead].build(items, total, pagination)


@router.post("", response_model=ApplicationRead, status_code=status.HTTP_201_CREATED)
def create_application(data: ApplicationInput, user: CurrentUser, db: DbSession, embedder: OptionalAIProvider):
    application = application_service.create_application(db, user, data)
    indexing_service.safe_sync(db, user, embedder, indexing_service.application_document(application))
    return application


@router.get("/{application_id}", response_model=ApplicationRead)
def get_application(application_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return application_service.get_application(db, user, application_id)


@router.put("/{application_id}", response_model=ApplicationRead)
def update_application(application_id: uuid.UUID, data: ApplicationInput, user: CurrentUser, db: DbSession, embedder: OptionalAIProvider):
    application = application_service.update_application(db, user, application_id, data)
    indexing_service.safe_sync(db, user, embedder, indexing_service.application_document(application))
    return application


@router.patch("/{application_id}/status", response_model=ApplicationRead)
def update_status(application_id: uuid.UUID, data: StatusUpdate, user: CurrentUser, db: DbSession):
    """Quick status change, used by the Kanban board and the detail page."""
    return application_service.update_status(db, user, application_id, data.status)


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_application(application_id: uuid.UUID, user: CurrentUser, db: DbSession):
    application_service.delete_application(db, user, application_id)
