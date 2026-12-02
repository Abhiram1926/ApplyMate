"""One tool call made by the AI agent: the audit log AND the confirmation queue.

Every tool call is recorded, whether it was a lookup ("search_applications") or a change
("create_reminder"). Changes are stored as PENDING and only run when the user confirms,
so this table answers two questions:
  - "What did the AI do on my behalf, with which arguments, and did it work?"
  - "What is the AI proposing that I still need to approve?"
"""

import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import AgentActionStatus, AgentToolKind, enum_column


class AgentAction(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "agent_actions"

    # Python-side default (like ChatMessage): several calls are saved in one transaction,
    # and they must keep the order in which the agent made them.
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(UTC), server_default=func.now(), nullable=False
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    session_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chat_sessions.id", ondelete="CASCADE"), index=True)
    # The assistant reply this call belongs to (set once the reply is saved).
    message_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("chat_messages.id", ondelete="CASCADE"), index=True)

    tool_name: Mapped[str] = mapped_column(String(64))
    kind: Mapped[AgentToolKind] = mapped_column(enum_column(AgentToolKind, "agent_tool_kind"))
    status: Mapped[AgentActionStatus] = mapped_column(enum_column(AgentActionStatus, "agent_action_status"), index=True)
    arguments: Mapped[dict] = mapped_column(JSONB)  # validated arguments, as the model sent them
    summary: Mapped[str] = mapped_column(String(500))  # human-readable: "Move 'Frontend Developer' to Interview"
    result: Mapped[dict | None] = mapped_column(JSONB)  # what the tool returned (small)
    error: Mapped[str | None] = mapped_column(String(500))
    duration_ms: Mapped[int | None]
    executed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    message: Mapped["ChatMessage | None"] = relationship(back_populates="actions")  # noqa: F821
