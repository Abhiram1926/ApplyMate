import uuid
from datetime import date, datetime

from pydantic import EmailStr, Field, field_validator

from app.models.enums import ApplicationStatus
from app.schemas.common import CleanInput, ORMModel, validate_http_url


class CompanyInput(CleanInput):
    name: str = Field(min_length=1, max_length=200)
    website: str | None = Field(default=None, max_length=500)
    industry: str | None = Field(default=None, max_length=120)
    location: str | None = Field(default=None, max_length=200)
    recruiter_name: str | None = Field(default=None, max_length=120)
    recruiter_email: EmailStr | None = None
    recruiter_phone: str | None = Field(default=None, max_length=40)
    notes: str | None = Field(default=None, max_length=5000)

    @field_validator("website")
    @classmethod
    def check_website(cls, value):
        return validate_http_url(value)


class CompanyRead(ORMModel):
    id: uuid.UUID
    name: str
    website: str | None
    industry: str | None
    location: str | None
    recruiter_name: str | None
    recruiter_email: str | None
    recruiter_phone: str | None
    notes: str | None
    created_at: datetime
    application_count: int = 0


class CompanyApplicationSummary(ORMModel):
    id: uuid.UUID
    job_title: str
    status: ApplicationStatus
    applied_on: date | None


class CompanyDetail(CompanyRead):
    applications: list[CompanyApplicationSummary] = []
