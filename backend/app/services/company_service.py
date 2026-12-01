"""Company business logic. Every query is scoped to the current user."""

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
from app.models import Company, JobApplication, User
from app.schemas.common import PaginationParams
from app.schemas.company import CompanyInput
from app.services.ownership import get_owned


def _application_count_subquery():
    # Correlated subquery: for each company row, count its applications.
    return (
        select(func.count(JobApplication.id))
        .where(JobApplication.company_id == Company.id)
        .correlate(Company)
        .scalar_subquery()
    )


def list_companies(db: Session, user: User, params: PaginationParams, search: str | None = None):
    count_col = _application_count_subquery().label("application_count")
    query = select(Company, count_col).where(Company.user_id == user.id)
    if search:
        pattern = f"%{search.strip()}%"
        # ilike = case-insensitive LIKE. The value is passed as a bound PARAMETER, never glued into SQL text.
        query = query.where(or_(Company.name.ilike(pattern), Company.industry.ilike(pattern), Company.location.ilike(pattern)))

    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.execute(query.order_by(func.lower(Company.name)).offset(params.offset).limit(params.page_size)).all()
    items = []
    for company, count in rows:
        company.application_count = count  # plain attribute, read by the response schema
        items.append(company)
    return items, total


def get_company(db: Session, user: User, company_id: uuid.UUID) -> Company:
    company = get_owned(db, Company, company_id, user, "Company")
    company.application_count = len(company.applications)
    return company


def find_by_name(db: Session, user: User, name: str) -> Company | None:
    return db.scalar(select(Company).where(Company.user_id == user.id, func.lower(Company.name) == name.strip().lower()))


def create_company(db: Session, user: User, data: CompanyInput) -> Company:
    if find_by_name(db, user, data.name):
        raise ConflictError(f'You already have a company called "{data.name}"')
    company = Company(user_id=user.id, **data.model_dump())
    db.add(company)
    _commit_or_conflict(db, data.name)
    db.refresh(company)
    company.application_count = 0
    return company


def get_or_create_by_name(db: Session, user: User, name: str) -> Company:
    """Used when an application is created with a typed company name."""
    existing = find_by_name(db, user, name)
    if existing:
        return existing
    company = Company(user_id=user.id, name=name.strip())
    db.add(company)
    db.flush()
    return company


def update_company(db: Session, user: User, company_id: uuid.UUID, data: CompanyInput) -> Company:
    company = get_owned(db, Company, company_id, user, "Company")
    duplicate = find_by_name(db, user, data.name)
    if duplicate and duplicate.id != company.id:
        raise ConflictError(f'You already have a company called "{data.name}"')
    for field, value in data.model_dump().items():
        setattr(company, field, value)
    _commit_or_conflict(db, data.name)
    db.refresh(company)
    company.application_count = len(company.applications)
    return company


def delete_company(db: Session, user: User, company_id: uuid.UUID) -> None:
    company = get_owned(db, Company, company_id, user, "Company")
    if company.applications:
        raise ConflictError(
            f"This company has {len(company.applications)} application(s). Delete or move them first."
        )
    db.delete(company)
    db.commit()


def _commit_or_conflict(db: Session, name: str) -> None:
    """The unique index is the final safety net (e.g. two simultaneous requests)."""
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ConflictError(f'You already have a company called "{name}"') from exc
