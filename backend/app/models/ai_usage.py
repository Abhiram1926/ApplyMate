"""One row per call to the AI provider: the raw data for AI monitoring.

Answers questions like: How many tokens did we use today? Which feature costs most?
Is Gemini slow or failing right now? Has this user hit their daily budget?

No prompt or response TEXT is stored here, only numbers and names (privacy + size).
"""

import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, UUIDPrimaryKeyMixin


class AIUsageEvent(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "ai_usage_events"
    # The budget check asks "tokens for THIS user since midnight", so index exactly that.
    __table_args__ = (Index("ix_ai_usage_events_user_created", "user_id", "created_at"),)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), server_default=func.now(), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    endpoint: Mapped[str] = mapped_column(String(120))  # "POST /ai/chat": which feature (route template, no ids)
    operation: Mapped[str] = mapped_column(String(32))  # generate_json | generate_text | generate_with_tools | embed
    model: Mapped[str] = mapped_column(String(64))
    success: Mapped[bool]
    error_code: Mapped[str | None] = mapped_column(String(64))  # e.g. "AIRateLimitedError"
    latency_ms: Mapped[int]
    prompt_tokens: Mapped[int | None]
    output_tokens: Mapped[int | None]
    total_tokens: Mapped[int | None]
    items: Mapped[int | None]  # embeddings: how many texts were embedded
