"""Shared pytest fixtures.

Test database strategy
----------------------
Tests use the real PostgreSQL server (so constraints, JSONB, partial indexes etc. are
really tested), but in a SEPARATE schema called `pytest_applymate`. A schema is a
namespace inside a database: `pytest_applymate.users` is a different table from `public.users`.
Your development data in `public` is never touched.

  - Once per test run: create the schema and all tables; drop the schema at the end.
  - Once per test: open a transaction, run the test, ROLL BACK. Every test starts with empty tables,
    and it's fast because nothing is really written to disk.
"""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Connection
from sqlalchemy.orm import Session

import app.models  # noqa: F401  (register all tables)
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.database.base import Base
from app.database.session import get_db
from app.main import app

TEST_SCHEMA = "pytest_applymate"


@pytest.fixture(scope="session")
def engine():
    settings = get_settings()
    test_engine = create_engine(
        settings.TEST_DATABASE_URL or settings.DATABASE_URL,
        # Every connection looks in the test schema first.
        # Look in the test schema first, then public (where the pgvector "vector" type lives).
        connect_args={"options": f"-csearch_path={TEST_SCHEMA},public", "connect_timeout": 15},
    )
    with test_engine.begin() as connection:
        connection.execute(text(f"DROP SCHEMA IF EXISTS {TEST_SCHEMA} CASCADE"))
        connection.execute(text(f"CREATE SCHEMA {TEST_SCHEMA}"))
        connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector SCHEMA public"))
        Base.metadata.create_all(connection)
    yield test_engine
    with test_engine.begin() as connection:
        connection.execute(text(f"DROP SCHEMA IF EXISTS {TEST_SCHEMA} CASCADE"))
    test_engine.dispose()


@pytest.fixture
def connection(engine) -> Generator[Connection, None, None]:
    conn = engine.connect()
    transaction = conn.begin()
    yield conn
    transaction.rollback()
    conn.close()


@pytest.fixture
def db_session(connection) -> Generator[Session, None, None]:
    # "create_savepoint": when app code calls session.commit(), SQLAlchemy only releases a
    # SAVEPOINT inside our outer transaction, so the final rollback still undoes everything.
    session = Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
    yield session
    session.close()


@pytest.fixture
def client(db_session) -> Generator[TestClient, None, None]:
    """HTTP client whose requests use the test session instead of the real database."""

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def no_real_ai(monkeypatch):
    """Tests must NEVER call the real Gemini API (cost, network, flakiness), even when
    a real key sits in backend/.env. Tests that need AI use the `fake_ai` fixture."""
    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", None)


@pytest.fixture
def fake_ai():
    """Replace the real Gemini provider with a fake for this test (also used for indexing)."""
    from app.api.deps import _optional_provider
    from app.services.ai.provider import get_ai_provider
    from tests.fake_ai import FakeAIProvider

    provider = FakeAIProvider()
    app.dependency_overrides[get_ai_provider] = lambda: provider
    app.dependency_overrides[_optional_provider] = lambda: provider
    yield provider
    app.dependency_overrides.pop(get_ai_provider, None)
    app.dependency_overrides.pop(_optional_provider, None)


@pytest.fixture(autouse=True)
def reset_rate_limits():
    """Each test starts with fresh rate-limit counters."""
    limiter.reset()
    yield
    limiter.reset()


def register(client: TestClient, email: str = "alice@example.com", password: str = "secret123", name: str = "Alice"):
    response = client.post("/api/v1/auth/register", json={"email": email, "password": password, "full_name": name})
    assert response.status_code == 201, response.text
    return response.json()


@pytest.fixture
def auth_headers(client) -> dict:
    """Headers for a freshly registered user "alice"."""
    token = register(client)["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def other_auth_headers(client) -> dict:
    """Headers for a SECOND user "bob", used to prove users can't see each other's data."""
    token = register(client, email="bob@example.com", name="Bob")["access_token"]
    return {"Authorization": f"Bearer {token}"}


def make_admin(db_session, email: str = "admin@example.com", password: str = "Admin-pass-123", name: str = "Ada Admin"):
    """An administrator account, created directly in the database (as the create_admin command does)."""
    from app.core.security import hash_password
    from app.models import User

    admin = User(email=email, full_name=name, password_hash=hash_password(password), role="admin")
    db_session.add(admin)
    db_session.commit()
    return admin


@pytest.fixture
def admin_headers(client, db_session) -> dict:
    """Headers for an administrator signed in through the ADMIN login."""
    make_admin(db_session)
    response = client.post("/api/v1/auth/admin/login", json={"email": "admin@example.com", "password": "Admin-pass-123"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
