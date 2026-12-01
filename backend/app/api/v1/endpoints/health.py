"""Health-check endpoint.

Used by the frontend (and later by Render) to answer two questions:
  1. Is the API running?
  2. Can the API reach PostgreSQL?
"""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import check_database_connection, get_db

router = APIRouter()


@router.get("/health")
def health_check(response: Response, db: Session = Depends(get_db)) -> dict:
    settings = get_settings()
    database_ok = check_database_connection(db)

    if not database_ok:
        # 503 = "Service Unavailable": the API is up, but a dependency (the DB) is not.
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return {
        "status": "ok" if database_ok else "degraded",
        "api": "ok",
        "database": "ok" if database_ok else "unreachable",
        "environment": settings.ENVIRONMENT,
        "version": "v1",
    }
