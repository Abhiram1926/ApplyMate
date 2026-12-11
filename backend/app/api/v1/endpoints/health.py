"""Public health check: GET /api/v1/health.

Used by the hosting platform and by the frontend to see whether the API answers. It is
public, so it reveals NOTHING about the infrastructure: just "ok" or "degraded" (503 when
the database can't be reached). The detailed view (database, AI, e-mail, response times)
is the admin-only GET /api/v1/admin/system-status.
"""

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.database.session import check_database_connection, get_db

router = APIRouter()


@router.get("/health")
def health_check(response: Response, db: Session = Depends(get_db)) -> dict:
    if not check_database_connection(db):
        # 503 = "Service Unavailable": the API is up, but it can't serve requests right now.
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return {"status": "degraded"}
    return {"status": "ok"}
