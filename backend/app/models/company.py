import uuid

from sqlalchemy import ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class Company(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "companies"
    __table_args__ = (
        # One user can't have two companies named "Acme" / "acme". Another user can.
        Index("uq_companies_user_id_lower_name", "user_id", text("lower(name)"), unique=True),
    )

    # ondelete="CASCADE": deleting a user deletes their companies at the database level.
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    website: Mapped[str | None] = mapped_column(String(500))
    industry: Mapped[str | None] = mapped_column(String(120))
    location: Mapped[str | None] = mapped_column(String(200))
    recruiter_name: Mapped[str | None] = mapped_column(String(120))
    recruiter_email: Mapped[str | None] = mapped_column(String(320))
    recruiter_phone: Mapped[str | None] = mapped_column(String(40))
    notes: Mapped[str | None] = mapped_column(Text)

    # Python-side link: company.applications -> list of JobApplication objects.
    applications: Mapped[list["JobApplication"]] = relationship(back_populates="company")  # noqa: F821
