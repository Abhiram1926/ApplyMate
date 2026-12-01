"""Tests for GET /api/v1/health.

We don't want unit tests to depend on a real PostgreSQL server, so we use
FastAPI's `dependency_overrides` to swap `get_db` for a fake, and
monkeypatch the connection check to return whatever we want.
"""

import pytest
from fastapi.testclient import TestClient

from app.api.v1.endpoints import health as health_module
from app.database.session import get_db
from app.main import app


def fake_get_db():
    yield None  # the endpoint only passes this into check_database_connection


@pytest.fixture
def client():
    app.dependency_overrides[get_db] = fake_get_db
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_health_returns_200_when_database_is_reachable(client, monkeypatch):
    monkeypatch.setattr(health_module, "check_database_connection", lambda db: True)

    response = client.get("/api/v1/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


def test_health_returns_503_when_database_is_down(client, monkeypatch):
    monkeypatch.setattr(health_module, "check_database_connection", lambda db: False)

    response = client.get("/api/v1/health")

    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["api"] == "ok"
    assert body["database"] == "unreachable"


def test_cors_allows_frontend_origin(client, monkeypatch):
    monkeypatch.setattr(health_module, "check_database_connection", lambda db: True)

    response = client.get("/api/v1/health", headers={"Origin": "http://localhost:5173"})

    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_rejects_unknown_origin(client, monkeypatch):
    monkeypatch.setattr(health_module, "check_database_connection", lambda db: True)

    response = client.get("/api/v1/health", headers={"Origin": "https://evil.example.com"})

    assert "access-control-allow-origin" not in response.headers
