"""Resume endpoints: /api/v1/resumes

Upload uses multipart/form-data (how browsers send files), not JSON.
"""

import uuid
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, File, Form, Response, UploadFile, status

from app.api.deps import AIUsageTracking, CurrentUser, DbSession, OptionalAIProvider
from app.core.config import get_settings
from app.schemas.resume import ResumeDetail, ResumeRead, ResumeUpdate
from app.services import resume_service
from app.services.ai import indexing_service

router = APIRouter(prefix="/resumes", tags=["Resumes"], dependencies=[AIUsageTracking])  # monitoring: records any AI calls


@router.get("", response_model=list[ResumeRead])
def list_resumes(user: CurrentUser, db: DbSession):
    return resume_service.list_resumes(db, user)


@router.post("", response_model=ResumeRead, status_code=status.HTTP_201_CREATED)
async def upload_resume(
    user: CurrentUser,
    db: DbSession,
    file: Annotated[UploadFile, File(description="PDF resume, max 5 MB")],
    embedder: OptionalAIProvider,
    title: Annotated[str | None, Form(max_length=200)] = None,
):
    data = await resume_service.read_upload(file, get_settings().MAX_RESUME_BYTES)
    resume = resume_service.create_resume(db, user, data=data, filename=file.filename, title=title)
    indexing_service.safe_sync(db, user, embedder, indexing_service.resume_document(resume_service.get_resume_with_text(db, user, resume.id)))
    return resume


@router.get("/{resume_id}", response_model=ResumeDetail)
def get_resume(resume_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return resume_service.get_resume_with_text(db, user, resume_id)


@router.get("/{resume_id}/file", response_class=Response)
def download_resume(resume_id: uuid.UUID, user: CurrentUser, db: DbSession):
    """Stream the PDF back, only to its owner (the JWT is required like any other endpoint)."""
    resume = resume_service.get_file(db, user, resume_id)
    filename = quote(resume.original_filename)  # RFC 5987 encoding handles spaces/unicode safely
    return Response(
        content=resume.file_data,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{filename}",
            "Cache-Control": "private, no-store",  # don't keep personal documents in shared caches
        },
    )


@router.put("/{resume_id}", response_model=ResumeDetail)
def rename_resume(resume_id: uuid.UUID, data: ResumeUpdate, user: CurrentUser, db: DbSession, embedder: OptionalAIProvider):
    resume = resume_service.rename_resume(db, user, resume_id, data.title)
    indexing_service.safe_sync(db, user, embedder, indexing_service.resume_document(resume))  # title is in every chunk header
    return resume


@router.put("/{resume_id}/default", response_model=ResumeDetail)
def set_default_resume(resume_id: uuid.UUID, user: CurrentUser, db: DbSession):
    return resume_service.set_default(db, user, resume_id)


@router.delete("/{resume_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resume(resume_id: uuid.UUID, user: CurrentUser, db: DbSession):
    resume_service.delete_resume(db, user, resume_id)
