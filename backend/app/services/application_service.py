"""Job application business logic. Every query is scoped to the current user."""

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Company, JobApplication, User
from app.models.enums import ApplicationStatus, DocumentSourceType
from app.schemas.application import ApplicationInput, ApplicationSort, SortDirection
from app.schemas.common import PaginationParams
from app.services import company_service
from app.services.ai import indexing_service
from app.services.ownership import get_owned

SORT_COLUMNS = {
    ApplicationSort.APPLIED_ON: JobApplication.applied_on,
    ApplicationSort.CREATED_AT: JobApplication.created_at,
    ApplicationSort.JOB_TITLE: func.lower(JobApplication.job_title),
    ApplicationSort.COMPANY: func.lower(Company.name),
    ApplicationSort.STATUS: JobApplication.status,
    ApplicationSort.FOLLOW_UP_ON: JobApplication.follow_up_on,
}


def list_applications(
    db: Session,
    user: User,
    params: PaginationParams,
    *,
    search: str | None = None,
    statuses: list[ApplicationStatus] | None = None,
    company_id: uuid.UUID | None = None,
    sort: ApplicationSort = ApplicationSort.APPLIED_ON,
    direction: SortDirection = SortDirection.DESC,
):
    # The join is needed for searching/sorting by company name.
    query = select(JobApplication).join(JobApplication.company).where(JobApplication.user_id == user.id)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.where(
            or_(JobApplication.job_title.ilike(pattern), Company.name.ilike(pattern), JobApplication.location.ilike(pattern))
        )
    if statuses:
        query = query.where(JobApplication.status.in_(statuses))
    if company_id:
        query = query.where(JobApplication.company_id == company_id)

    total = db.scalar(select(func.count()).select_from(query.subquery()))

    column = SORT_COLUMNS[sort]
    ordered = column.asc().nulls_last() if direction == SortDirection.ASC else column.desc().nulls_last()
    # Secondary sort on created_at makes the order stable when many rows share a date.
    query = query.order_by(ordered, JobApplication.created_at.desc())
    items = db.scalars(query.offset(params.offset).limit(params.page_size)).unique().all()
    return items, total


def get_application(db: Session, user: User, application_id: uuid.UUID) -> JobApplication:
    return get_owned(db, JobApplication, application_id, user, "Application")


def _resolve_company(db: Session, user: User, data: ApplicationInput) -> Company:
    if data.company_id:
        # Ownership check: you can't attach your application to someone else's company.
        return get_owned(db, Company, data.company_id, user, "Company")
    return company_service.get_or_create_by_name(db, user, data.company_name)


def _fields(data: ApplicationInput) -> dict:
    return data.model_dump(exclude={"company_id", "company_name"})


def create_application(db: Session, user: User, data: ApplicationInput) -> JobApplication:
    company = _resolve_company(db, user, data)
    application = JobApplication(user_id=user.id, company_id=company.id, **_fields(data))
    db.add(application)
    db.commit()
    db.refresh(application)
    return application


def update_application(db: Session, user: User, application_id: uuid.UUID, data: ApplicationInput) -> JobApplication:
    application = get_application(db, user, application_id)
    company = _resolve_company(db, user, data)
    application.company_id = company.id
    for field, value in _fields(data).items():
        setattr(application, field, value)
    db.commit()
    db.refresh(application)
    return application


def update_status(db: Session, user: User, application_id: uuid.UUID, status: ApplicationStatus) -> JobApplication:
    application = get_application(db, user, application_id)
    application.status = status
    db.commit()
    db.refresh(application)
    return application


def delete_application(db: Session, user: User, application_id: uuid.UUID) -> None:
    application = get_application(db, user, application_id)
    indexing_service.delete_source(db, user, DocumentSourceType.APPLICATION, application.id)
    db.delete(application)
    db.commit()
