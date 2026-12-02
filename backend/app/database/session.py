"""Database connection setup.

- `engine`       : manages a pool of connections to PostgreSQL.
- `SessionLocal` : a factory that creates a new Session (one "conversation" with the DB).
- `get_db`       : a FastAPI dependency that gives each request its own Session
                   and always closes it afterwards.
"""

from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,  # test a pooled connection before using it (avoids "stale connection" errors)
    connect_args={"connect_timeout": settings.DB_CONNECT_TIMEOUT},  # fail fast if PostgreSQL is down
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db  # the endpoint runs here
    finally:
        db.close()  # runs even if the endpoint raised an error


def check_database_connection(db: Session) -> bool:
    """Run the simplest possible query. True = PostgreSQL answered."""
    try:
        db.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def pgvector_version(db: Session) -> str | None:
    """The installed pgvector version, or None. Semantic search and RAG need it."""
    try:
        return db.scalar(text("SELECT extversion FROM pg_extension WHERE extname = 'vector'"))
    except Exception:
        return None
