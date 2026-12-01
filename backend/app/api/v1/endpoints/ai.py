"""AI endpoints: /api/v1/ai/...

Every AI call:
  - requires login (CurrentUser),
  - is rate limited per user (AIRateLimit),
  - goes through the AI provider dependency (replaced by a fake in tests).
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.api.deps import AIRateLimit, CurrentUser, DbSession
from app.core.config import get_settings
from app.models.enums import AnalysisType
from app.schemas.ai import AIStatus, AnalysisRead, AnalysisRequest, AnalysisSummary
from app.schemas.common import Page, Pagination
from app.services.ai import analysis_service
from app.services.ai.provider import AIProvider, get_ai_provider

router = APIRouter(prefix="/ai", tags=["AI"])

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
