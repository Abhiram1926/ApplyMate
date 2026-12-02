import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import ChatRole, enum_column


class ChatSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "chat_sessions"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))

    # order_by keeps messages in conversation order. delete-orphan: deleting a session deletes its messages.
    messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="session",
        order_by="ChatMessage.created_at",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class ChatMessage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "chat_messages"

    # Override: PostgreSQL's now() is the TRANSACTION start time, so a question and its answer
    # saved in one transaction would get identical timestamps and an unstable order.
    # A Python-side default gives each message its own microsecond-precise time.
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), server_default=func.now(), nullable=False
    )

    session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chat_sessions.id", ondelete="CASCADE"), index=True)
    role: Mapped[ChatRole] = mapped_column(enum_column(ChatRole, "chat_role"))
    content: Mapped[str] = mapped_column(Text)
    total_tokens: Mapped[int | None]
    # RAG: the sources this answer cited ([S1] -> resume/job, section, snippet). NULL when none.
    citations: Mapped[list | None] = mapped_column(JSONB)

    session: Mapped[ChatSession] = relationship(back_populates="messages")
    # Phase 15: the tools the agent used while writing this answer (selectin: loaded in one extra query).
    actions: Mapped[list["AgentAction"]] = relationship(  # noqa: F821
        back_populates="message", order_by="AgentAction.created_at", lazy="selectin", passive_deletes=True
    )
