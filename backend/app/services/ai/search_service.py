"""Semantic search over a user's own chunks + "similar applications".

similarity = 1 - cosine distance. pgvector's `<=>` operator returns cosine DISTANCE
(0 = same direction, 2 = opposite); with normalised vectors, 1 - distance is the
cosine similarity shown to users as a 0-100% match.
"""

import math
import uuid

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import DocumentChunk, JobApplication, User
from app.models.enums import DocumentSourceType
from app.services.ai.privacy import prepare_text
from app.services.ai.provider import AIProvider
from app.services.ownership import get_owned


def _enable_filtered_hnsw(db: Session) -> None:
    """pgvector >= 0.8: keep scanning the HNSW index until enough rows pass the WHERE filter.

    Without it, an index scan returns ~40 nearest rows of ALL users, THEN filters by user_id,
    so a user could get fewer results than asked for. SET LOCAL lasts for this transaction only.
    """
    db.execute(text("SET LOCAL hnsw.iterative_scan = 'relaxed_order'"))


def search_chunks(db: Session, user: User, query_vector: list[float], *, source_types=None, exclude_source: uuid.UUID | None = None, limit: int = 8):
    distance = DocumentChunk.embedding.cosine_distance(query_vector)
    query = select(DocumentChunk, distance.label("distance")).where(DocumentChunk.user_id == user.id)
    if source_types:
        query = query.where(DocumentChunk.source_type.in_(source_types))
    if exclude_source:
        query = query.where(DocumentChunk.source_id != exclude_source)
    _enable_filtered_hnsw(db)
    return db.execute(query.order_by(distance).limit(limit)).all()


def _result(chunk: DocumentChunk, distance: float) -> dict:
    return {
        "chunk_id": chunk.id,
        "source_type": chunk.source_type,
        "source_id": chunk.source_id,
        "source_title": chunk.source_title,
        "section": chunk.section,
        "content": chunk.content,
        "score": round(max(0.0, 1 - float(distance)), 4),
    }


def semantic_search(db: Session, user: User, provider: AIProvider, query: str, source_types: list[DocumentSourceType] | None, limit: int) -> list[dict]:
    query_vector = provider.embed([prepare_text(query, 2000)], task_type="RETRIEVAL_QUERY")[0]
    return [_result(chunk, distance) for chunk, distance in search_chunks(db, user, query_vector, source_types=source_types, limit=limit)]


def similar_applications(db: Session, user: User, application_id: uuid.UUID, limit: int = 5) -> list[dict]:
    """Average this application's chunk vectors into one 'profile' vector, then find the
    nearest chunks of OTHER applications and keep the best score per application.
    Uses stored vectors only: no AI call."""
    application = get_owned(db, JobApplication, application_id, user, "Application")
    vectors = db.scalars(
        select(DocumentChunk.embedding).where(
            DocumentChunk.user_id == user.id,
            DocumentChunk.source_type == DocumentSourceType.APPLICATION,
            DocumentChunk.source_id == application.id,
        )
    ).all()
    if not vectors:
        return []
    dims = len(vectors[0])
    mean = [sum(float(v[i]) for v in vectors) / len(vectors) for i in range(dims)]
    length = math.sqrt(sum(x * x for x in mean)) or 1.0
    profile = [x / length for x in mean]

    best: dict[uuid.UUID, float] = {}
    for chunk, distance in search_chunks(db, user, profile, source_types=[DocumentSourceType.APPLICATION], exclude_source=application.id, limit=limit * 6):
        best[chunk.source_id] = max(best.get(chunk.source_id, 0.0), 1 - float(distance))

    ranked = sorted(best.items(), key=lambda item: item[1], reverse=True)[:limit]
    applications = {
        a.id: a for a in db.scalars(select(JobApplication).where(JobApplication.user_id == user.id, JobApplication.id.in_([i for i, _ in ranked]))).unique()
    }
    return [
        {
            "id": app_id,
            "job_title": applications[app_id].job_title,
            "company_name": applications[app_id].company.name,
            "status": applications[app_id].status,
            "score": round(score, 4),
        }
        for app_id, score in ranked
        if app_id in applications
    ]
