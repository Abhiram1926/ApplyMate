"""Base class and shared column mixins for all SQLAlchemy models.

Every table class inherits from `Base`. Alembic reads `Base.metadata`
(the collection of all table definitions) to generate migrations.
"""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, MetaData, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

# Predictable constraint names, e.g. "fk_job_applications_user_id_users".
# Without this, PostgreSQL invents names and Alembic can't reliably drop/alter them later.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class UUIDPrimaryKeyMixin:
    """`id` column: a random UUID generated in Python (no DB extension needed).

    UUIDs instead of 1, 2, 3...: IDs can't be guessed or enumerated
    (/applications/41 -> /applications/42), and don't reveal how many rows exist.
    """

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)


class TimestampMixin:
    """created_at / updated_at, stored as `timestamptz` (timezone-aware, kept in UTC).

    server_default=func.now() -> PostgreSQL fills the value itself on INSERT.
    onupdate=func.now()       -> SQLAlchemy sets it again on every UPDATE.
    """

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )
