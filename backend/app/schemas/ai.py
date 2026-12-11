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
    configured: bool  # only whether AI works; which model or key is used is admin-only


# ---------- Phase 9 ----------

ExperienceLevel = Literal["intern", "junior", "mid", "senior"]
InterviewCategory = Literal[
    "job_description", "javascript", "react", "python", "fastapi", "sql", "full_stack", "hr", "project_based"
]


class InterviewQuestionsRequest(CleanInput):
    role: str = Field(min_length=2, max_length=120)
    experience_level: ExperienceLevel = "junior"
    category: InterviewCategory
    count: int = Field(default=6, ge=3, le=12)  # split across beginner / intermediate / advanced
    application_id: uuid.UUID | None = None  # use this application's saved job description
    job_description: str | None = Field(default=None, max_length=30000)  # ...or paste one
    project_description: str | None = Field(default=None, max_length=3000)  # for project-based interviews

    @model_validator(mode="after")
    def need_job_description(self):
        if self.category == "job_description" and not self.application_id and not (self.job_description or "").strip():
            raise ValueError("Paste a job description or choose an application for job-description questions")
        return self


class InterviewPrepRequest(CleanInput):
    """Build a full interview-prep set from a saved resume analysis / job match / optimization."""

    analysis_id: uuid.UUID
    per_level: int = Field(default=17, ge=5, le=25)  # 17 x 3 levels = 51 questions
    experience_level: ExperienceLevel = "junior"
    force: bool = False  # True: generate a fresh set even if one exists for this analysis


class InterviewPrepProgress(CleanInput):
    """Question ids the candidate has practiced / bookmarked (saved on the server, so it syncs across devices)."""

    practiced: list[str] = Field(default_factory=list, max_length=300)
    bookmarked: list[str] = Field(default_factory=list, max_length=300)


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
    use_documents: bool = True  # RAG over the user's resumes and job descriptions
    use_tools: bool = False  # Phase 15: agent mode (look things up, propose changes)
    timezone: str | None = Field(default=None, max_length=64)  # IANA name, e.g. "Asia/Kolkata", for dates the agent writes


class ChatSessionRename(CleanInput):
    title: str = Field(min_length=1, max_length=200)


class Citation(BaseModel):
    label: str  # "S1"
    source_type: str  # "resume" | "application"
    source_id: uuid.UUID
    source_title: str
    section: str | None
    snippet: str
    score: float


class AgentActionRead(ORMModel):
    """One tool call by the agent, for the chat UI and the activity log."""

    id: uuid.UUID
    session_id: uuid.UUID
    message_id: uuid.UUID | None
    tool_name: str
    kind: str  # "read" | "write"
    status: str  # completed | failed | pending | cancelled | expired
    summary: str
    arguments: dict[str, Any]
    result: dict[str, Any] | None
    error: str | None
    duration_ms: int | None
    created_at: datetime
    executed_at: datetime | None


class ChatMessageRead(ORMModel):
    id: uuid.UUID
    role: str
    content: str
    created_at: datetime
    citations: list[Citation] | None = None
    actions: list[AgentActionRead] = []


# ---------- writing drafts: cover letter, follow-up and thank-you emails ----------

DraftKind = Literal["cover_letter", "follow_up_email", "thank_you_email"]
DraftTone = Literal["professional", "friendly", "enthusiastic"]


class WritingDraftRequest(CleanInput):
    application_id: uuid.UUID
    kind: DraftKind
    resume_id: uuid.UUID | None = None  # default resume when omitted
    tone: DraftTone = "professional"
    recipient_name: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=1000)  # e.g. "Interviewed with Priya on Monday about the API design"


class DraftRemoval(BaseModel):
    item: str
    reason: str


class WritingDraftResponse(BaseModel):
    kind: DraftKind
    subject: str
    body: str
    removed: list[DraftRemoval]  # sentences our honesty check took out, with the reason
    resume_title: str
    total_tokens: int | None = None


class AskRequest(CleanInput):
    question: str = Field(min_length=3, max_length=1000)
    source_types: list[Literal["resume", "application"]] | None = None


class AskResponse(BaseModel):
    answer: str
    grounded: bool  # True when the answer cites at least one real source
    citations: list[Citation]  # sources actually cited, in order
    sources: list[Citation]  # everything retrieved (for transparency)
    total_tokens: int | None = None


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


# ---------- Phase 16: AI usage monitoring ----------


class UsageTotals(BaseModel):
    calls: int
    errors: int
    error_rate: float | None  # 0.05 = 5% of calls failed
    total_tokens: int
    avg_latency_ms: int | None
    p95_latency_ms: int | None


class UsageGroup(BaseModel):
    name: str
    calls: int
    errors: int
    total_tokens: int
    avg_latency_ms: int | None


class UsageDay(BaseModel):
    date: str
    calls: int
    total_tokens: int


class UsageError(BaseModel):
    created_at: datetime
    endpoint: str
    operation: str
    error_code: str | None


class AIUsageSummary(BaseModel):
    days: int
    daily_token_limit: int | None
    tokens_today: int
    totals: UsageTotals
    by_endpoint: list[UsageGroup]
    by_operation: list[UsageGroup]
    daily: list[UsageDay]
    recent_errors: list[UsageError]
