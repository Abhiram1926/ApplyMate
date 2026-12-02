"""Keep the vector index (document_chunks) in sync with resumes and applications.

sync = chunk the current text -> hash each chunk -> if the hashes equal what is stored,
nothing changed (no AI call) -> otherwise embed and replace this source's chunks.

Indexing runs right after a save, but it is "best effort": if the AI is not configured
or fails, the resume/application is still saved. The index is then stale, the status
endpoint reports it, and /search/reindex repairs it.
"""

import hashlib
import logging
import uuid
from dataclasses import dataclass

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, undefer

from app.core.errors import AppError
from app.models import DocumentChunk, JobApplication, Resume, User
from app.models.enums import DocumentSourceType
from app.services.ai.privacy import redact_personal_info
from app.services.ai.provider import AIProvider
from app.utils.chunking import chunk_text

logger = logging.getLogger("applymate.ai.indexing")

MAX_SOURCE_CHARS = 60_000  # a resume or JD longer than this is cut (cost control)


@dataclass
class SourceDocument:
    source_type: DocumentSourceType
    source_id: uuid.UUID
    title: str
    text: str

    def prepared_text(self) -> str:
        return redact_personal_info(self.text)[:MAX_SOURCE_CHARS]

    def source_hash(self, model: str) -> str:
        return _hash(model, self.title + "\n" + self.prepared_text())


def resume_document(resume: Resume) -> SourceDocument:
    return SourceDocument(DocumentSourceType.RESUME, resume.id, f"Resume: {resume.title}", resume.extracted_text or "")


def application_document(application: JobApplication) -> SourceDocument:
    parts = [
        f"Job title: {application.job_title}",
        f"Company: {application.company.name}",
        f"Location: {application.location}" if application.location else "",
        application.job_description or "",
        f"Notes:\n{application.notes}" if application.notes else "",
    ]
    text = "\n\n".join(part for part in parts if part)
    # An application with only a title has nothing worth searching.
    has_content = bool(application.job_description or application.notes)
    return SourceDocument(
        DocumentSourceType.APPLICATION,
        application.id,
        f"Job: {application.job_title} at {application.company.name}",
        text if has_content else "",
    )


def embedding_input(title: str, section: str | None, content: str) -> str:
    """Contextual chunk header: a chunk saying "5 years" means more when the model also
    sees which document and section it came from."""
    header = f"{title}\nSection: {section}" if section else title
    return f"{header}\n\n{content}"


def _hash(model: str, text: str) -> str:
    return hashlib.sha256(f"{model}\n{text}".encode()).hexdigest()


def sync_document(db: Session, user: User, provider: AIProvider, document: SourceDocument) -> int:
    """Returns how many chunks were (re)embedded. 0 = already up to date (no AI call made)."""
    chunks = chunk_text(document.prepared_text())
    source_hash = document.source_hash(provider.embedding_model)
    inputs = [embedding_input(document.title, chunk.section, chunk.content) for chunk in chunks]
    hashes = [_hash(provider.embedding_model, item) for item in inputs]

    source_filter = (
        DocumentChunk.user_id == user.id,
        DocumentChunk.source_type == document.source_type,
        DocumentChunk.source_id == document.source_id,
    )
    stored = db.scalars(select(DocumentChunk.content_hash).where(*source_filter).order_by(DocumentChunk.chunk_index)).all()

    if list(stored) == hashes:
        return 0  # same text, same model: nothing to do, no AI call

    vectors = provider.embed(inputs, task_type="RETRIEVAL_DOCUMENT") if inputs else []
    db.execute(delete(DocumentChunk).where(*source_filter))
    for chunk, vector, digest in zip(chunks, vectors, hashes, strict=True):
        db.add(
            DocumentChunk(
                user_id=user.id,
                source_type=document.source_type,
                source_id=document.source_id,
                source_title=document.title[:300],
                source_hash=source_hash,
                chunk_index=chunk.index,
                section=chunk.section,
                content=chunk.content,
                content_hash=digest,
                embedding_model=provider.embedding_model,
                embedding=vector,
                meta={"chars": len(chunk.content)},
            )
        )
    db.commit()
    return len(chunks)


def safe_sync(db: Session, user: User, provider: AIProvider | None, document: SourceDocument) -> bool:
    """Best-effort indexing after a save. Never lets an AI problem break the save itself."""
    if provider is None:
        return False
    try:
        sync_document(db, user, provider, document)
        return True
    except AppError as exc:
        db.rollback()
        logger.warning("Indexing %s %s skipped: %s", document.source_type, document.source_id, exc.message)
        return False


def delete_source(db: Session, user: User, source_type: DocumentSourceType, source_id: uuid.UUID) -> None:
    """Called by the resume/application services inside their own delete transaction."""
    db.execute(
        delete(DocumentChunk).where(
            DocumentChunk.user_id == user.id, DocumentChunk.source_type == source_type, DocumentChunk.source_id == source_id
        )
    )


def all_documents(db: Session, user: User) -> list[SourceDocument]:
    resumes = db.scalars(select(Resume).options(undefer(Resume.extracted_text)).where(Resume.user_id == user.id)).all()
    applications = db.scalars(select(JobApplication).where(JobApplication.user_id == user.id)).unique().all()
    return [resume_document(r) for r in resumes] + [application_document(a) for a in applications]


def reindex_all(db: Session, user: User, provider: AIProvider) -> dict:
    documents = all_documents(db, user)
    embedded = sum(sync_document(db, user, provider, document) for document in documents)
    # Remove chunks whose source no longer exists (e.g. deleted while AI was down).
    live = {(d.source_type, d.source_id) for d in documents}
    for source_type, source_id in db.execute(select(DocumentChunk.source_type, DocumentChunk.source_id).where(DocumentChunk.user_id == user.id).distinct()).all():
        if (source_type, source_id) not in live:
            delete_source(db, user, source_type, source_id)
    db.commit()
    return {"sources": len(documents), "chunks_embedded": embedded}


def index_status(db: Session, user: User, embedding_model: str) -> dict:
    documents = [d for d in all_documents(db, user) if d.text.strip()]
    stored = {
        (source_type, source_id): source_hash
        for source_type, source_id, source_hash in db.execute(
            select(DocumentChunk.source_type, DocumentChunk.source_id, func.min(DocumentChunk.source_hash))
            .where(DocumentChunk.user_id == user.id)
            .group_by(DocumentChunk.source_type, DocumentChunk.source_id)
        ).all()
    }
    indexed = [d for d in documents if stored.get((d.source_type, d.source_id)) == d.source_hash(embedding_model)]
    total_chunks = db.scalar(select(func.count()).select_from(DocumentChunk).where(DocumentChunk.user_id == user.id))
    return {
        "searchable_sources": len(documents),
        "indexed_sources": len(indexed),
        "stale_sources": len(documents) - len(indexed),
        "total_chunks": total_chunks,
    }
