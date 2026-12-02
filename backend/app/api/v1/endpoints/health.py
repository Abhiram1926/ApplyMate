"""Health-check endpoint.

Used by the frontend and by Render's health checks to answer:
  1. Is the API running?
  2. Can the API reach PostgreSQL?
  3. Is pgvector installed (semantic search / RAG)? Is an AI key configured?

It is called every few seconds, so it never calls Gemini (cost) and reveals no secrets.
Only the database decides the status code: without AI the app still works (degraded features).
"""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import check_database_connection, get_db, pgvector_version

router = APIRouter()


@router.get("/health")
def health_check(response: Response, db: Session = Depends(get_db)) -> dict:
    settings = get_settings()
    database_ok = check_database_connection(db)

    if not database_ok:
        # 503 = "Service Unavailable": the API is up, but a dependency (the DB) is not.
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    vector = pgvector_version(db) if database_ok else None
    return {
        "status": "ok" if database_ok else "degraded",
        "api": "ok",
        "database": "ok" if database_ok else "unreachable",
        "pgvector": vector or "missing",
        "ai": ("configured" if settings.gemini_key_valid else "invalid_key") if settings.GEMINI_API_KEY else "not_configured",
        "environment": settings.ENVIRONMENT,
        "version": "v1",
    }
