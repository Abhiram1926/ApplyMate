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
        connect_args={"options": f"-csearch_path={TEST_SCHEMA}", "connect_timeout": 3},
    )
    with test_engine.begin() as connection:
        connection.execute(text(f"DROP SCHEMA IF EXISTS {TEST_SCHEMA} CASCADE"))
        connection.execute(text(f"CREATE SCHEMA {TEST_SCHEMA}"))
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


@pytest.fixture
def fake_ai():
    """Replace the real Gemini provider with a fake for this test."""
    from app.services.ai.provider import get_ai_provider
    from tests.fake_ai import FakeAIProvider

    provider = FakeAIProvider()
    app.dependency_overrides[get_ai_provider] = lambda: provider
    yield provider
    app.dependency_overrides.pop(get_ai_provider, None)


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
