"""AI endpoints: /api/v1/ai/...

Every AI call:
  - requires login (CurrentUser),
  - is rate limited per user (AIRateLimit),
  - goes through the AI provider dependency (replaced by a fake in tests).
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.api.deps import AIRateLimit, AIUsageTracking, CurrentUser, DbSession
from app.core.config import get_settings
from app.models.enums import AnalysisType
from app.schemas.ai import (
    AgentActionRead,
    AIStatus,
    AIUsageSummary,
    AnalysisRead,
    AnalysisRequest,
    AnalysisSummary,
    AskRequest,
    AskResponse,
    ChatMessageRead,
    ChatRequest,
    ChatResponse,
    ChatSessionRead,
    ChatSessionRename,
    ChatSessionSummary,
    EvaluateAnswerRequest,
    InterviewPrepProgress,
    InterviewPrepRequest,
    InterviewQuestionsRequest,
    WritingDraftRequest,
    WritingDraftResponse,
)
from app.schemas.common import Page, Pagination
from app.services.ai import agent_service, analysis_service, chat_service, interview_service, monitoring, rag_service, writing_service
from app.services.ai.provider import AIProvider, get_ai_provider

router = APIRouter(prefix="/ai", tags=["AI"], dependencies=[AIUsageTracking])  # monitoring: records any AI calls

Provider = Annotated[AIProvider, Depends(get_ai_provider)]


def _read(analysis, cached: bool) -> AnalysisRead:
    response = AnalysisRead.model_validate(analysis)
    response.cached = cached
    return response


@router.get("/status", response_model=AIStatus)
def ai_status(user: CurrentUser):
    """Lets the frontend show a friendly banner when no API key is configured."""
    settings = get_settings()
    return AIStatus(configured=bool(settings.GEMINI_API_KEY), model=settings.GEMINI_MODEL)


@router.post("/resume-analysis", response_model=AnalysisRead, dependencies=[AIRateLimit])
def resume_analysis(request: AnalysisRequest, user: CurrentUser, db: DbSession, provider: Provider):
    analysis, cached = analysis_service.run_analysis(db, user, provider, request, AnalysisType.RESUME_ANALYSIS)
    return _read(analysis, cached)


@router.post("/job-match", response_model=AnalysisRead, dependencies=[AIRateLimit])
def job_match(request: AnalysisRequest, user: CurrentUser, db: DbSession, provider: Provider):
    analysis, cached = analysis_service.run_analysis(db, user, provider, request, AnalysisType.JOB_MATCH)
    return _read(analysis, cached)


@router.post("/optimize-resume", response_model=AnalysisRead, dependencies=[AIRateLimit])
def optimize_resume(request: AnalysisRequest, user: CurrentUser, db: DbSession, provider: Provider):
    """Tailor existing resume content to a job. Rewrites that add skills, tools or numbers
    not in the resume are removed by our code and listed in result.truthfulness."""
    analysis, cached = analysis_service.run_analysis(db, user, provider, request, AnalysisType.RESUME_OPTIMIZATION)
    return _read(analysis, cached)


@router.post("/interview-questions", response_model=AnalysisRead, dependencies=[AIRateLimit])
def interview_questions(request: InterviewQuestionsRequest, user: CurrentUser, db: DbSession, provider: Provider):
    return _read(interview_service.generate_questions(db, user, provider, request), cached=False)


@router.post("/interview-prep", response_model=AnalysisRead, dependencies=[AIRateLimit])
def interview_prep(request: InterviewPrepRequest, user: CurrentUser, db: DbSession, provider: Provider):
    """50+ questions (beginner / intermediate / advanced) built from a saved resume analysis:
    its job description, the skills it found on the resume and the gaps it found."""
    prep, cached = interview_service.generate_prep(db, user, provider, request)
    return _read(prep, cached)


@router.put("/interview-prep/{prep_id}/progress", response_model=InterviewPrepProgress)
def save_interview_progress(prep_id: uuid.UUID, progress: InterviewPrepProgress, user: CurrentUser, db: DbSession):
    """Which questions the candidate practiced / bookmarked. No AI call."""
    return interview_service.save_prep_progress(db, user, prep_id, progress)


@router.post("/evaluate-answer", response_model=AnalysisRead, dependencies=[AIRateLimit])
def evaluate_answer(request: EvaluateAnswerRequest, user: CurrentUser, db: DbSession, provider: Provider):
    return _read(interview_service.evaluate_answer(db, user, provider, request), cached=False)


# ---------- writing drafts ----------


@router.post("/writing-draft", response_model=WritingDraftResponse, dependencies=[AIRateLimit])
def writing_draft(request: WritingDraftRequest, user: CurrentUser, db: DbSession, provider: Provider):
    """A cover letter, follow-up email or thank-you email for one application, built only from the resume.
    Sentences that claim skills or numbers the resume doesn't have are removed and listed in `removed`.
    Not stored: edit it and copy it."""
    return writing_service.write_draft(db, user, provider, request)


# ---------- RAG: ask my documents ----------


@router.post("/ask", response_model=AskResponse, dependencies=[AIRateLimit])
def ask(request: AskRequest, user: CurrentUser, db: DbSession, provider: Provider):
    """Answer a question from the user's own resumes/job descriptions, with citations."""
    return rag_service.answer_question(db, user, provider, request.question, request.source_types)


# ---------- career assistant ----------


@router.post("/chat", response_model=ChatResponse, dependencies=[AIRateLimit])
def chat(request: ChatRequest, user: CurrentUser, db: DbSession, provider: Provider):
    session, user_message, assistant_message = chat_service.send_message(db, user, provider, request)
    return ChatResponse(
        session=ChatSessionSummary.model_validate(session),
        user_message=ChatMessageRead.model_validate(user_message),
        assistant_message=ChatMessageRead.model_validate(assistant_message),
    )


@router.get("/chat/sessions", response_model=list[ChatSessionSummary])
def list_chat_sessions(user: CurrentUser, db: DbSession):
    return chat_service.list_sessions(db, user)


@router.get("/chat/sessions/{session_id}", response_model=ChatSessionRead)
def get_chat_session(session_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return chat_service.get_session(db, user, session_id)


@router.put("/chat/sessions/{session_id}", response_model=ChatSessionSummary)
def rename_chat_session(session_id: uuid.UUID, data: ChatSessionRename, user: CurrentUser, db: DbSession):
    return chat_service.rename_session(db, user, session_id, data.title)


@router.delete("/chat/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chat_session(session_id: uuid.UUID, user: CurrentUser, db: DbSession):
    chat_service.delete_session(db, user, session_id)


# ---------- monitoring ----------


@router.get("/usage", response_model=AIUsageSummary)
def ai_usage(user: CurrentUser, db: DbSession, days: Annotated[int, Query(ge=1, le=90)] = 30):
    """Your AI usage: calls, tokens, latency, errors, and today's budget."""
    return monitoring.usage_summary(db, user, days, get_settings().AI_DAILY_TOKEN_LIMIT_PER_USER)


# ---------- agent: tool-call log and confirmations ----------


@router.get("/agent/actions", response_model=list[AgentActionRead])
def list_agent_actions(
    user: CurrentUser,
    db: DbSession,
    session_id: uuid.UUID | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
):
    """Everything the agent did or proposed for this user, newest first."""
    return agent_service.list_actions(db, user, session_id=session_id, limit=limit)


@router.post("/agent/actions/{action_id}/confirm", response_model=AgentActionRead)
def confirm_agent_action(action_id: uuid.UUID, user: CurrentUser, db: DbSession):
    """Run a change the agent proposed. Only the owner can confirm, only once, only while it is fresh."""
    return agent_service.confirm_action(db, user, action_id)


@router.post("/agent/actions/{action_id}/cancel", response_model=AgentActionRead)
def cancel_agent_action(action_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return agent_service.cancel_action(db, user, action_id)


# ---------- history ----------


@router.get("/analyses", response_model=Page[AnalysisSummary])
def list_analyses(
    user: CurrentUser,
    db: DbSession,
    pagination: Pagination,
    analysis_type: Annotated[list[AnalysisType] | None, Query(alias="type")] = None,
    application_id: uuid.UUID | None = None,
):
    items, total = analysis_service.list_analyses(db, user, pagination, analysis_type, application_id)
    return Page[AnalysisSummary].build(items, total, pagination)


@router.get("/analyses/{analysis_id}", response_model=AnalysisRead)
def get_analysis(analysis_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return _read(analysis_service.get_analysis(db, user, analysis_id), cached=False)


@router.delete("/analyses/{analysis_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_analysis(analysis_id: uuid.UUID, user: CurrentUser, db: DbSession):
    analysis_service.delete_analysis(db, user, analysis_id)
