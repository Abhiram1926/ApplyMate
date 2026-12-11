"""Admin-side tables: platform settings, request and system logs, password-reset tokens.

Logs never contain passwords, tokens, API keys, request bodies or AI prompts: only what is
needed to monitor the platform (route template, status, duration, a short safe message).
"""

import uuid
from datetime import UTC, datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, Identity, Index, SmallInteger, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, UUIDPrimaryKeyMixin


def _now() -> datetime:
    return datetime.now(UTC)


class PlatformSetting(Base):
    """Key/value settings an admin can change at runtime (e.g. registration_open)."""

    __tablename__ = "platform_settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[dict | list | str | int | bool | None] = mapped_column(JSONB)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, server_default=func.now(), onupdate=_now)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))


class RequestLog(Base):
    """One row per API request: the data behind API Monitoring."""

    __tablename__ = "request_logs"
    __table_args__ = (Index("ix_request_logs_created_at", "created_at"),)

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, server_default=func.now(), nullable=False)
    method: Mapped[str] = mapped_column(String(8))
    route: Mapped[str] = mapped_column(String(200))  # the route TEMPLATE, e.g. /api/v1/applications/{application_id}
    status_code: Mapped[int] = mapped_column(SmallInteger)
    duration_ms: Mapped[int]
    user_id: Mapped[uuid.UUID | None]  # no foreign key: logs outlive deleted accounts and must stay cheap to write


class SystemLog(Base):
    """Errors and security events: application errors, auth failures, AI errors, admin actions."""

    __tablename__ = "system_logs"
    __table_args__ = (Index("ix_system_logs_created_at", "created_at"), Index("ix_system_logs_category", "category"))

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, server_default=func.now(), nullable=False)
    category: Mapped[str] = mapped_column(String(16))  # auth | api | ai | app | admin
    level: Mapped[str] = mapped_column(String(8))  # info | warning | error
    event: Mapped[str] = mapped_column(String(64))  # e.g. login_failed, unhandled_error, user_deactivated
    message: Mapped[str | None] = mapped_column(String(500))
    route: Mapped[str | None] = mapped_column(String(200))
    user_id: Mapped[uuid.UUID | None]  # who it happened to / who did it
    details: Mapped[dict | None] = mapped_column(JSONB)


class PasswordResetToken(UUIDPrimaryKeyMixin, Base):
    """A one-time password-reset link. Only a SHA-256 hash of the secret is stored."""

    __tablename__ = "password_reset_tokens"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, server_default=func.now(), nullable=False)
    created_by_admin: Mapped[bool] = mapped_column(default=False)
