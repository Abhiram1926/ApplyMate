import uuid

from sqlalchemy import ForeignKey, Index, LargeBinary, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class Resume(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """A PDF resume version.

    The PDF bytes are stored IN PostgreSQL (bytea) instead of on disk because:
      - hosting platforms like Render have an ephemeral filesystem (files vanish on redeploy),
      - there is no public folder that could accidentally expose files,
      - database backups include the resumes automatically.
    `deferred=True` means the (up to 5 MB) bytes are only loaded when explicitly accessed,
    so listing resumes stays fast.
    """

    __tablename__ = "resumes"
    __table_args__ = (
        # Partial unique index: at most ONE default resume per user.
        Index("uq_resumes_one_default_per_user", "user_id", unique=True, postgresql_where=text("is_default")),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))  # user-facing name, e.g. "Frontend resume v2"
    original_filename: Mapped[str] = mapped_column(String(255))  # display only, never used as a path
    content_type: Mapped[str] = mapped_column(String(100), default="application/pdf")
    file_size_bytes: Mapped[int]
    page_count: Mapped[int]
    sha256: Mapped[str] = mapped_column(String(64))  # detects duplicate uploads
    file_data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    extracted_text: Mapped[str] = mapped_column(Text, deferred=True)
    is_default: Mapped[bool] = mapped_column(default=False)
