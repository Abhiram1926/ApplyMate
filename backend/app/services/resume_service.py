"""Resume business logic: upload, list, default handling, delete."""

import hashlib
import uuid

from fastapi import UploadFile
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, undefer

from app.core.config import get_settings
from app.core.errors import ConflictError, NotFoundError, PayloadTooLargeError, ValidationAppError
from app.models import Resume, User
from app.models.enums import DocumentSourceType
from app.services.ai import indexing_service
from app.services.ownership import get_owned
from app.utils.pdf import PDFValidationError, safe_display_filename, validate_and_extract

CHUNK_SIZE = 64 * 1024


def _with_text_length(resume: Resume, length: int) -> Resume:
    resume.text_length = length
    return resume


def list_resumes(db: Session, user: User) -> list[Resume]:
    # Load length(extracted_text) without loading the text itself.
    rows = db.execute(
        select(Resume, func.length(Resume.extracted_text))
        .where(Resume.user_id == user.id)
        .order_by(Resume.is_default.desc(), Resume.created_at.desc())
    ).all()
    return [_with_text_length(resume, length or 0) for resume, length in rows]


def get_resume(db: Session, user: User, resume_id: uuid.UUID, *, with_text: bool = False) -> Resume:
    resume = get_owned(db, Resume, resume_id, user, "Resume")
    if with_text:
        _with_text_length(resume, len(resume.extracted_text or ""))
    return resume


def get_resume_with_text(db: Session, user: User, resume_id: uuid.UUID) -> Resume:
    resume = db.scalar(
        select(Resume).options(undefer(Resume.extracted_text)).where(Resume.id == resume_id, Resume.user_id == user.id)
    )
    if resume is None:
        raise NotFoundError("Resume not found")
    return _with_text_length(resume, len(resume.extracted_text or ""))


async def read_upload(file: UploadFile, max_bytes: int) -> bytes:
    """Read in chunks and stop as soon as the limit is exceeded (never load a 2 GB file into memory)."""
    data = bytearray()
    while chunk := await file.read(CHUNK_SIZE):
        data.extend(chunk)
        if len(data) > max_bytes:
            raise PayloadTooLargeError(f"The file is too large. Maximum size is {max_bytes // (1024 * 1024)} MB.")
    return bytes(data)


def create_resume(db: Session, user: User, *, data: bytes, filename: str | None, title: str | None) -> Resume:
    settings = get_settings()
    try:
        extracted = validate_and_extract(data, max_bytes=settings.MAX_RESUME_BYTES, max_pages=settings.MAX_RESUME_PAGES)
    except PDFValidationError as exc:
        raise ValidationAppError(str(exc)) from exc

    digest = hashlib.sha256(data).hexdigest()
    duplicate = db.scalar(select(Resume).where(Resume.user_id == user.id, Resume.sha256 == digest))
    if duplicate:
        raise ConflictError(f'You already uploaded this exact file as "{duplicate.title}".')

    display_name = safe_display_filename(filename)
    has_resumes = db.scalar(select(func.count()).select_from(Resume).where(Resume.user_id == user.id)) > 0
    resume = Resume(
        user_id=user.id,
        title=(title or "").strip()[:200] or display_name.rsplit(".", 1)[0] or "My resume",
        original_filename=display_name,
        content_type="application/pdf",
        file_size_bytes=len(data),
        page_count=extracted.page_count,
        sha256=digest,
        file_data=data,
        extracted_text=extracted.text,
        is_default=not has_resumes,  # the first resume becomes the default automatically
    )
    db.add(resume)
    db.commit()
    db.refresh(resume)
    return _with_text_length(resume, len(extracted.text))


def rename_resume(db: Session, user: User, resume_id: uuid.UUID, title: str) -> Resume:
    resume = get_resume(db, user, resume_id)
    resume.title = title
    db.commit()
    return get_resume_with_text(db, user, resume_id)


def set_default(db: Session, user: User, resume_id: uuid.UUID) -> Resume:
    resume = get_resume(db, user, resume_id)
    # Unset the old default FIRST and flush, otherwise the partial unique index
    # (one default per user) would briefly see two defaults and reject the update.
    db.execute(update(Resume).where(Resume.user_id == user.id, Resume.is_default.is_(True)).values(is_default=False))
    db.flush()
    resume.is_default = True
    db.commit()
    return get_resume_with_text(db, user, resume_id)


def delete_resume(db: Session, user: User, resume_id: uuid.UUID) -> None:
    resume = get_resume(db, user, resume_id)
    was_default = resume.is_default
    indexing_service.delete_source(db, user, DocumentSourceType.RESUME, resume.id)
    db.delete(resume)
    db.flush()
    if was_default:  # promote the newest remaining resume
        newest = db.scalar(select(Resume).where(Resume.user_id == user.id).order_by(Resume.created_at.desc()).limit(1))
        if newest:
            newest.is_default = True
    db.commit()


def get_file(db: Session, user: User, resume_id: uuid.UUID) -> Resume:
    resume = db.scalar(
        select(Resume).options(undefer(Resume.file_data)).where(Resume.id == resume_id, Resume.user_id == user.id)
    )
    if resume is None:
        raise NotFoundError("Resume not found")
    return resume
