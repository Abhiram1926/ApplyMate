"""Request/response shapes for the AI endpoints."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

from app.models.enums import AnalysisType
from app.schemas.common import CleanInput, ORMModel


class AnalysisRequest(CleanInput):
    """resume_id: omit to use the default resume.
    Job description: pass it directly, or pass application_id to use that application's saved description.
    force: True re-runs the AI even if an identical analysis exists."""

    resume_id: uuid.UUID | None = None
    application_id: uuid.UUID | None = None
    job_description: str | None = Field(default=None, max_length=30000)
    force: bool = False

    @model_validator(mode="after")
    def need_job_description(self):
        if not self.application_id and not self.job_description:
            raise ValueError("Paste a job description or choose an application")
        return self


class AnalysisSummary(ORMModel):
    id: uuid.UUID
    analysis_type: AnalysisType
    title: str
    resume_id: uuid.UUID | None
    application_id: uuid.UUID | None
    match_score: int | None
    model_name: str
    total_tokens: int | None
    created_at: datetime


class AnalysisRead(AnalysisSummary):
    job_description: str | None
    result: dict[str, Any]
    cached: bool = False


class AIStatus(BaseModel):
    configured: bool
    model: str


# ---------- Phase 9 ----------

ExperienceLevel = Literal["intern", "junior", "mid", "senior"]
InterviewCategory = Literal[
    "javascript", "react", "python", "fastapi", "sql", "full_stack", "hr", "project_based"
]


class InterviewQuestionsRequest(CleanInput):
    role: str = Field(min_length=2, max_length=120)
    experience_level: ExperienceLevel = "junior"
    category: InterviewCategory
    count: int = Field(default=5, ge=1, le=10)
    application_id: uuid.UUID | None = None  # optional: tailor to this job's description
    project_description: str | None = Field(default=None, max_length=3000)  # for project-based interviews


class EvaluateAnswerRequest(CleanInput):
    question: str = Field(min_length=5, max_length=2000)
    answer: str = Field(min_length=10, max_length=6000)
    role: str = Field(min_length=2, max_length=120)
    experience_level: ExperienceLevel = "junior"
    category: InterviewCategory


class ChatRequest(CleanInput):
    session_id: uuid.UUID | None = None  # omit to start a new conversation
    message: str = Field(min_length=1, max_length=4000)
    include_job_search_context: bool = True


class ChatSessionRename(CleanInput):
    title: str = Field(min_length=1, max_length=200)


class ChatMessageRead(ORMModel):
    id: uuid.UUID
    role: str
    content: str
    created_at: datetime


class ChatSessionSummary(ORMModel):
    id: uuid.UUID
    title: str
    created_at: datetime
    updated_at: datetime


class ChatSessionRead(ChatSessionSummary):
    messages: list[ChatMessageRead]


class ChatResponse(BaseModel):
    session: ChatSessionSummary
    user_message: ChatMessageRead
    assistant_message: ChatMessageRead
