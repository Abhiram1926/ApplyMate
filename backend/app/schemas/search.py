import uuid

from pydantic import BaseModel, Field

from app.models.enums import ApplicationStatus, DocumentSourceType
from app.schemas.common import CleanInput


class SearchRequest(CleanInput):
    query: str = Field(min_length=2, max_length=500)
    source_types: list[DocumentSourceType] | None = None  # None = search everything
    limit: int = Field(default=8, ge=1, le=20)


class SearchResult(BaseModel):
    chunk_id: uuid.UUID
    source_type: DocumentSourceType
    source_id: uuid.UUID
    source_title: str
    section: str | None
    content: str
    score: float  # cosine similarity 0..1


class SearchResponse(BaseModel):
    query: str
    results: list[SearchResult]


class IndexStatus(BaseModel):
    configured: bool
    embedding_model: str
    searchable_sources: int
    indexed_sources: int
    stale_sources: int
    total_chunks: int


class ReindexResult(BaseModel):
    sources: int
    chunks_embedded: int


class SimilarApplication(BaseModel):
    id: uuid.UUID
    job_title: str
    company_name: str
    status: ApplicationStatus
    score: float
