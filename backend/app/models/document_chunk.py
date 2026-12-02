"""Chunks of user documents with their embeddings (vector search / RAG).

An EMBEDDING is a list of numbers (here 768) that represents the MEANING of a text.
Texts with similar meaning get vectors that point in similar directions, so
"React developer" and "frontend engineer using React" end up close together even
though they share few exact words.

pgvector adds:
  - the `vector(768)` column type,
  - distance operators, e.g. `<=>` = cosine distance (0 = same direction),
  - HNSW indexes: an approximate-nearest-neighbour graph that finds the closest vectors
    without comparing against every row.
"""

import uuid
from typing import Any

from pgvector.sqlalchemy import Vector
from sqlalchemy import ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.models.enums import DocumentSourceType, enum_column

# Fixed by the migration: changing it means a new migration AND re-embedding everything.
EMBEDDING_DIMENSIONS = 768


class DocumentChunk(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "document_chunks"
    __table_args__ = (
        # "All chunks of this resume / application" (re-index, delete).
        Index("ix_document_chunks_source", "user_id", "source_type", "source_id"),
        # Approximate nearest-neighbour index for cosine distance.
        Index(
            "ix_document_chunks_embedding_hnsw",
            "embedding",
            postgresql_using="hnsw",
            postgresql_with={"m": 16, "ef_construction": 64},
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # Polymorphic link: source_id points at a resume OR an application (no FK possible),
    # so the services delete chunks explicitly when the source is deleted.
    source_type: Mapped[DocumentSourceType] = mapped_column(enum_column(DocumentSourceType, "document_source_type"))
    source_id: Mapped[uuid.UUID]
    source_title: Mapped[str] = mapped_column(String(300))  # shown in search results and citations
    # Hash of the whole source text these chunks were built from -> detects a stale index.
    # (Not updated_at: a status change updates the row without changing any searchable words.)
    source_hash: Mapped[str] = mapped_column(String(64))
    chunk_index: Mapped[int]
    section: Mapped[str | None] = mapped_column(String(120))
    content: Mapped[str] = mapped_column(Text)  # the chunk text shown to users (already PII-redacted)
    content_hash: Mapped[str] = mapped_column(String(64))  # sha256(model + embedded text): skip unchanged chunks
    embedding_model: Mapped[str] = mapped_column(String(80))
    embedding: Mapped[list[float]] = mapped_column(Vector(EMBEDDING_DIMENSIONS))
    meta: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
