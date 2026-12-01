import uuid
from typing import Any

from sqlalchemy import ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import AnalysisType, enum_column


class AIAnalysis(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One stored AI result (resume analysis, job match, questions, answer feedback).

    `result` is JSONB: PostgreSQL's binary JSON type. The structure is validated by
    Pydantic BEFORE saving, so we only ever store well-formed results.
    `input_hash` lets us reuse an identical earlier analysis instead of paying for a new AI call.
    """

    __tablename__ = "ai_analyses"
    __table_args__ = (Index("ix_ai_analyses_user_type_hash", "user_id", "analysis_type", "input_hash"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    analysis_type: Mapped[AnalysisType] = mapped_column(enum_column(AnalysisType, "analysis_type"))
    resume_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("resumes.id", ondelete="SET NULL"), index=True)
    application_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("job_applications.id", ondelete="SET NULL"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))  # e.g. "Frontend Developer @ Acme"
    job_description: Mapped[str | None] = mapped_column(Text)
    input_hash: Mapped[str] = mapped_column(String(64))
    match_score: Mapped[int | None]  # 0-100, only for resume_analysis / job_match
    result: Mapped[dict[str, Any]] = mapped_column(JSONB)
    model_name: Mapped[str] = mapped_column(String(80))
    prompt_tokens: Mapped[int | None]
    output_tokens: Mapped[int | None]
    total_tokens: Mapped[int | None]
