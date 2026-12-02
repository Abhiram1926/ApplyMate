"""Semantic search endpoints: /api/v1/search/..."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import AIRateLimit, AIUsageTracking, CurrentUser, DbSession, OptionalAIProvider
from app.core.config import get_settings
from app.schemas.search import IndexStatus, ReindexResult, SearchRequest, SearchResponse, SimilarApplication
from app.services.ai import indexing_service, search_service
from app.services.ai.provider import AIProvider, get_ai_provider

router = APIRouter(prefix="/search", tags=["Semantic search"], dependencies=[AIUsageTracking])  # monitoring: records any AI calls

Provider = Annotated[AIProvider, Depends(get_ai_provider)]


@router.post("", response_model=SearchResponse, dependencies=[AIRateLimit])
def search(request: SearchRequest, user: CurrentUser, db: DbSession, provider: Provider):
    """Find the passages in YOUR resumes and job descriptions closest in meaning to the query."""
    results = search_service.semantic_search(db, user, provider, request.query, request.source_types, request.limit)
    return SearchResponse(query=request.query, results=results)


@router.get("/status", response_model=IndexStatus)
def status(user: CurrentUser, db: DbSession, embedder: OptionalAIProvider):
    # Use the SAME provider that indexes: the hash includes its embedding model,
    # so switching models correctly shows every source as stale until reindexed.
    model = embedder.embedding_model if embedder else get_settings().GEMINI_EMBEDDING_MODEL
    return IndexStatus(configured=embedder is not None, embedding_model=model, **indexing_service.index_status(db, user, model))


@router.post("/reindex", response_model=ReindexResult, dependencies=[AIRateLimit])
def reindex(user: CurrentUser, db: DbSession, provider: Provider):
    """Bring every resume and application into the index. Unchanged text costs nothing."""
    return indexing_service.reindex_all(db, user, provider)


@router.get("/similar-applications/{application_id}", response_model=list[SimilarApplication])
def similar_applications(application_id: uuid.UUID, user: CurrentUser, db: DbSession):
    """Uses stored vectors only, so it works without calling the AI."""
    return search_service.similar_applications(db, user, application_id)
