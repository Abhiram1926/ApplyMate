import uuid
from datetime import date, datetime
from enum import StrEnum

from pydantic import Field, field_validator, model_validator

from app.models.enums import ApplicationStatus, WorkMode
from app.schemas.common import CleanInput, ORMModel, validate_http_url


class ApplicationInput(CleanInput):
    """Create AND full update (PUT) body.

    The company can be given as an existing `company_id` OR as a `company_name`
    (the backend finds the user's company with that name, or creates it).
    """

    company_id: uuid.UUID | None = None
    company_name: str | None = Field(default=None, max_length=200)
    job_title: str = Field(min_length=1, max_length=200)
    job_description: str | None = Field(default=None, max_length=30000)
    location: str | None = Field(default=None, max_length=200)
    work_mode: WorkMode | None = None
    salary_min: int | None = Field(default=None, ge=0, le=100_000_000)
    salary_max: int | None = Field(default=None, ge=0, le=100_000_000)
    salary_currency: str | None = Field(default=None, min_length=3, max_length=3)
    job_url: str | None = Field(default=None, max_length=1000)
    applied_on: date | None = None
    status: ApplicationStatus = ApplicationStatus.APPLIED
    notes: str | None = Field(default=None, max_length=10000)
    follow_up_on: date | None = None

    @field_validator("job_url")
    @classmethod
    def check_url(cls, value):
        return validate_http_url(value)

    @field_validator("salary_currency")
    @classmethod
    def upper_currency(cls, value):
        return value.upper() if value else value

    @model_validator(mode="after")
    def check_rules(self):
        if not self.company_id and not self.company_name:
            raise ValueError("Choose a company or enter a company name")
        if self.salary_min is not None and self.salary_max is not None and self.salary_min > self.salary_max:
            raise ValueError("Minimum salary cannot be greater than maximum salary")
        return self


class StatusUpdate(CleanInput):
    status: ApplicationStatus


class CompanySummary(ORMModel):
    id: uuid.UUID
    name: str


class ApplicationRead(ORMModel):
    id: uuid.UUID
    company: CompanySummary
    job_title: str
    job_description: str | None
    location: str | None
    work_mode: WorkMode | None
    salary_min: int | None
    salary_max: int | None
    salary_currency: str | None
    job_url: str | None
    applied_on: date | None
    status: ApplicationStatus
    notes: str | None
    follow_up_on: date | None
    created_at: datetime
    updated_at: datetime


class ApplicationSort(StrEnum):
    APPLIED_ON = "applied_on"
    CREATED_AT = "created_at"
    JOB_TITLE = "job_title"
    COMPANY = "company"
    STATUS = "status"
    FOLLOW_UP_ON = "follow_up_on"


class SortDirection(StrEnum):
    ASC = "asc"
    DESC = "desc"
