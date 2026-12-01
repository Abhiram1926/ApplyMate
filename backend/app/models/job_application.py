import uuid
from datetime import date

from sqlalchemy import Date, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import ApplicationStatus, WorkMode, enum_column


class JobApplication(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "job_applications"
    __table_args__ = (
        # Speeds up the most common query: "my applications with status X, newest first".
        Index("ix_job_applications_user_status_applied", "user_id", "status", "applied_on"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # RESTRICT: you can't delete a company that still has applications (protects data).
    company_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("companies.id", ondelete="RESTRICT"), index=True)

    job_title: Mapped[str] = mapped_column(String(200))
    job_description: Mapped[str | None] = mapped_column(Text)
    location: Mapped[str | None] = mapped_column(String(200))
    work_mode: Mapped[WorkMode | None] = mapped_column(enum_column(WorkMode, "work_mode"))
    salary_min: Mapped[int | None]
    salary_max: Mapped[int | None]
    salary_currency: Mapped[str | None] = mapped_column(String(3))  # ISO code: "INR", "USD"
    job_url: Mapped[str | None] = mapped_column(String(1000))
    applied_on: Mapped[date | None] = mapped_column(Date)
    status: Mapped[ApplicationStatus] = mapped_column(
        enum_column(ApplicationStatus, "application_status"), default=ApplicationStatus.APPLIED
    )
    notes: Mapped[str | None] = mapped_column(Text)
    follow_up_on: Mapped[date | None] = mapped_column(Date)

    # lazy="joined": load the company in the same SQL query (we almost always display its name).
    company: Mapped["Company"] = relationship(back_populates="applications", lazy="joined")  # noqa: F821
    interviews: Mapped[list["Interview"]] = relationship(  # noqa: F821
        back_populates="application", cascade="all, delete-orphan", passive_deletes=True
    )
