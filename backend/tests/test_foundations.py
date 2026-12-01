"""Tests for cross-cutting API behaviour: error format, limits, headers, pagination, config."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, ValidationError

from app.core.config import Settings
from app.core.errors import NotFoundError, register_exception_handlers
from app.core.middleware import BodySizeLimitMiddleware, SecurityHeadersMiddleware
from app.core.rate_limit import SlidingWindowRateLimiter
from app.schemas.common import Page, PaginationParams


def build_test_app() -> FastAPI:
    """A tiny app using our real middleware and error handlers."""
    app = FastAPI()
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=100)
    app.add_middleware(SecurityHeadersMiddleware)
    register_exception_handlers(app)

    class Item(BaseModel):
        name: str
        quantity: int

    @app.post("/items")
    def create_item(item: Item):
        return item

    @app.get("/missing")
    def missing():
        raise NotFoundError("Thing not found")

    @app.get("/boom")
    def boom():
        raise RuntimeError("secret internal detail")

    return app


@pytest.fixture
def test_client():
    return TestClient(build_test_app(), raise_server_exceptions=False)


def test_app_errors_use_consistent_format(test_client):
    response = test_client.get("/missing")
    assert response.status_code == 404
    assert response.json() == {"error": {"code": "not_found", "message": "Thing not found", "details": None}}


def test_unknown_route_uses_consistent_format(test_client):
    response = test_client.get("/nope")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_validation_errors_list_fields(test_client):
    response = test_client.post("/items", json={"name": "x", "quantity": "many"})
    assert response.status_code == 422
    body = response.json()["error"]
    assert body["code"] == "validation_error"
    assert body["details"][0]["field"] == "quantity"


def test_unexpected_errors_hide_internal_details(test_client):
    response = test_client.get("/boom")
    assert response.status_code == 500
    assert "secret" not in response.text
    assert response.json()["error"]["code"] == "internal_error"


def test_body_size_limit_rejects_large_requests(test_client):
    response = test_client.post("/items", content=b"x" * 500, headers={"Content-Type": "application/json"})
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "payload_too_large"


def test_body_size_limit_allows_small_requests(test_client):
    assert test_client.post("/items", json={"name": "pen", "quantity": 2}).status_code == 200


def test_security_headers_present(test_client):
    headers = test_client.get("/missing").headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["x-frame-options"] == "DENY"


def test_rate_limiter_blocks_after_limit_and_isolates_keys():
    limiter = SlidingWindowRateLimiter()
    assert all(limiter.hit("ip-1", limit=3, window_seconds=60) is None for _ in range(3))
    assert limiter.hit("ip-1", limit=3, window_seconds=60) > 0  # 4th request blocked
    assert limiter.hit("ip-2", limit=3, window_seconds=60) is None  # other clients unaffected


def test_page_metadata():
    page = Page[int].build(items=[1, 2], total=45, params=PaginationParams(page=2, page_size=20))
    assert (page.pages, page.page, page.total) == (3, 2, 45)
    assert PaginationParams(page=3, page_size=10).offset == 20


@pytest.mark.parametrize("raw", ["postgres://u:p@host:5432/db", "postgresql://u:p@host:5432/db"])
def test_hosting_database_urls_get_the_psycopg_driver(raw):
    settings = Settings(DATABASE_URL=raw, _env_file=None)
    assert settings.DATABASE_URL == "postgresql+psycopg://u:p@host:5432/db"


def test_production_refuses_insecure_settings():
    with pytest.raises(ValidationError, match="JWT_SECRET_KEY"):
        Settings(ENVIRONMENT="production", CORS_ORIGINS="https://app.example.com", _env_file=None)
    with pytest.raises(ValidationError, match="localhost"):
        Settings(ENVIRONMENT="production", JWT_SECRET_KEY="x" * 40, CORS_ORIGINS="http://localhost:5173", _env_file=None)
    ok = Settings(ENVIRONMENT="production", JWT_SECRET_KEY="x" * 40, CORS_ORIGINS="https://app.example.com", _env_file=None)
    assert ok.is_production
