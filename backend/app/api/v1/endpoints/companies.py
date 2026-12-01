"""Company endpoints: /api/v1/companies"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.common import Page, Pagination
from app.schemas.company import CompanyDetail, CompanyInput, CompanyRead
from app.services import company_service

router = APIRouter(prefix="/companies", tags=["Companies"])


@router.get("", response_model=Page[CompanyRead])
def list_companies(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    search: Annotated[str | None, Query(max_length=100)] = None,
):
    items, total = company_service.list_companies(db, user, pagination, search)
    return Page[CompanyRead].build(items, total, pagination)


@router.post("", response_model=CompanyRead, status_code=status.HTTP_201_CREATED)
def create_company(data: CompanyInput, user: CurrentUser, db: DbSession):
    return company_service.create_company(db, user, data)


@router.get("/{company_id}", response_model=CompanyDetail)
def get_company(company_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return company_service.get_company(db, user, company_id)


@router.put("/{company_id}", response_model=CompanyRead)
def update_company(company_id: uuid.UUID, data: CompanyInput, user: CurrentUser, db: DbSession):
    return company_service.update_company(db, user, company_id, data)


@router.delete("/{company_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_company(company_id: uuid.UUID, user: CurrentUser, db: DbSession):
    company_service.delete_company(db, user, company_id)
