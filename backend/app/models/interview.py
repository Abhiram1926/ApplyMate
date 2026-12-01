import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import InterviewMode, InterviewStatus, enum_column


class Interview(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "interviews"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    application_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("job_applications.id", ondelete="CASCADE"), index=True
    )
    round_name: Mapped[str] = mapped_column(String(120))  # "Technical round 1", "HR"
    # timestamptz: an exact moment in time. Stored in UTC, shown in the user's local time.
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    duration_minutes: Mapped[int] = mapped_column(default=60)
    mode: Mapped[InterviewMode] = mapped_column(enum_column(InterviewMode, "interview_mode"), default=InterviewMode.VIDEO)
    meeting_link: Mapped[str | None] = mapped_column(String(1000))
    location: Mapped[str | None] = mapped_column(String(300))
    interviewer_name: Mapped[str | None] = mapped_column(String(120))
    interviewer_email: Mapped[str | None] = mapped_column(String(320))
    status: Mapped[InterviewStatus] = mapped_column(
        enum_column(InterviewStatus, "interview_status"), default=InterviewStatus.SCHEDULED
    )
    notes: Mapped[str | None] = mapped_column(Text)

    application: Mapped["JobApplication"] = relationship(back_populates="interviews", lazy="joined")  # noqa: F821
