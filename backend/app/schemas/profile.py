"""My Profile: a job seeker's career details (skills, education, experience, preferences)."""

from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORMModel

Short = Field(default=None, max_length=160)


class EducationItem(BaseModel):
    school: str = Field(min_length=1, max_length=160)
    degree: str | None = Field(default=None, max_length=160)
    field: str | None = Field(default=None, max_length=160)
    start_year: int | None = Field(default=None, ge=1950, le=2100)
    end_year: int | None = Field(default=None, ge=1950, le=2100)
    grade: str | None = Field(default=None, max_length=40)


class ExperienceItem(BaseModel):
    company: str = Field(min_length=1, max_length=160)
    title: str = Field(min_length=1, max_length=160)
    location: str | None = Field(default=None, max_length=120)
    start: str | None = Field(default=None, max_length=20)  # "2024-06" or free text like "Jun 2024"
    end: str | None = Field(default=None, max_length=20)  # empty = current role
    description: str | None = Field(default=None, max_length=2000)


class CareerPreferences(BaseModel):
    roles: list[str] = Field(default_factory=list, max_length=10)
    locations: list[str] = Field(default_factory=list, max_length=10)
    work_modes: list[str] = Field(default_factory=list, max_length=3)
    job_types: list[str] = Field(default_factory=list, max_length=5)
    salary_min: int | None = Field(default=None, ge=0, le=1_000_000_000)
    salary_currency: str | None = Field(default=None, max_length=3)
    notice_period: str | None = Field(default=None, max_length=60)
    open_to_relocation: bool | None = None

    @field_validator("work_modes")
    @classmethod
    def known_modes(cls, value: list[str]) -> list[str]:
        allowed = {"onsite", "remote", "hybrid"}
        if any(mode not in allowed for mode in value):
            raise ValueError("Work modes must be onsite, remote or hybrid")
        return value

    @field_validator("roles", "locations", "job_types")
    @classmethod
    def clean_list(cls, value: list[str]) -> list[str]:
        return [item.strip()[:80] for item in value if item and item.strip()]


class ProfileData(BaseModel):
    headline: str | None = Short
    location: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    linkedin_url: str | None = Field(default=None, max_length=300)
    portfolio_url: str | None = Field(default=None, max_length=300)
    summary: str | None = Field(default=None, max_length=3000)
    skills: list[str] = Field(default_factory=list, max_length=60)
    education: list[EducationItem] = Field(default_factory=list, max_length=10)
    experience: list[ExperienceItem] = Field(default_factory=list, max_length=20)
    preferences: CareerPreferences = Field(default_factory=CareerPreferences)

    @field_validator("skills")
    @classmethod
    def unique_skills(cls, value: list[str]) -> list[str]:
        seen, cleaned = set(), []
        for skill in value:
            skill = skill.strip()[:60]
            if skill and skill.lower() not in seen:
                seen.add(skill.lower())
                cleaned.append(skill)
        return cleaned

    @field_validator("linkedin_url", "portfolio_url")
    @classmethod
    def http_only(cls, value: str | None) -> str | None:
        if value and value.strip():
            value = value.strip()
            if not value.lower().startswith(("http://", "https://")):
                value = f"https://{value}"
            return value
        return None


class ProfileRead(ProfileData, ORMModel):
    updated_at: datetime | None = None


class PlatformNotice(BaseModel):
    announcement: str | None
