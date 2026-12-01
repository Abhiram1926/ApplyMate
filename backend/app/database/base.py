"""Base class for all SQLAlchemy models.

Every table class (User, JobApplication, ...) will inherit from `Base`.
Alembic reads `Base.metadata` to know which tables should exist.
Models are added in Phase 3.
"""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass
