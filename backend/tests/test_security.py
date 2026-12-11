"""Cross-cutting security checks on the REAL application."""

import re
import uuid

import pytest

from app.main import app

PUBLIC_ROUTES = {
    ("GET", "/api/v1/health"),
    ("POST", "/api/v1/auth/register"),
    ("POST", "/api/v1/auth/login"),
    ("POST", "/api/v1/auth/admin/login"),
    ("POST", "/api/v1/auth/forgot-password"),
    ("POST", "/api/v1/auth/reset-password"),
}


def all_api_routes():
    # The OpenAPI schema is FastAPI's public, documented list of every endpoint
    # (more stable than walking internal router objects, which differ between versions).
    for path, operations in app.openapi()["paths"].items():
        if path.startswith("/api/v1"):
            for method in operations:
                yield method.upper(), path


def test_route_inventory_is_complete():
    routes = set(all_api_routes())
    assert len(routes) > 40  # guards against the sweep silently testing nothing
    assert PUBLIC_ROUTES <= routes


@pytest.mark.parametrize(("method", "path"), sorted(set(all_api_routes()) - PUBLIC_ROUTES))
def test_every_non_public_route_requires_authentication(client, method, path):
    """If someone adds an endpoint and forgets `user: CurrentUser`, this test fails."""
    concrete = re.sub(r"\{[^}]+\}", str(uuid.uuid4()), path)  # fill {id} placeholders
    response = client.request(method, concrete, json={})
    assert response.status_code == 401, f"{method} {path} answered {response.status_code} without a token"


def test_password_hash_never_returned(client, auth_headers):
    for response in (client.get("/api/v1/auth/me", headers=auth_headers),):
        assert "password" not in response.text and "$argon2" not in response.text


def test_security_headers_on_real_app(client):
    headers = client.get("/api/v1/health").headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["x-frame-options"] == "DENY"
    assert "referrer-policy" in headers


def test_cors_preflight_allows_frontend_only(client):
    allowed = client.options(
        "/api/v1/auth/login",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"},
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.options(
        "/api/v1/auth/login",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in blocked.headers


def test_huge_request_body_rejected_before_processing(client):
    response = client.post("/api/v1/auth/login", content=b"x" * (7 * 1024 * 1024), headers={"Content-Type": "application/json"})
    assert response.status_code == 413


def test_sql_injection_attempts_are_harmless(client, auth_headers):
    client.post("/api/v1/applications", headers=auth_headers, json={"company_name": "Acme", "job_title": "Dev"})
    for payload in ["' OR 1=1 --", "%' ; DROP TABLE users; --", "\\"]:
        response = client.get("/api/v1/applications", headers=auth_headers, params={"search": payload})
        assert response.status_code == 200
        assert response.json()["total"] == 0  # treated as plain text, matched nothing
    assert client.get("/api/v1/auth/me", headers=auth_headers).status_code == 200  # users table still there


def test_invalid_uuid_in_path_is_rejected_cleanly(client, auth_headers):
    response = client.get("/api/v1/applications/not-a-uuid", headers=auth_headers)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_client_ip_uses_trusted_proxy_header_only_when_configured(monkeypatch):
    """Behind Vercel the real IP is in x-real-ip; elsewhere that header must be ignored (spoofable)."""
    from starlette.requests import Request

    from app.core.config import get_settings
    from app.core.rate_limit import client_ip

    request = Request({"type": "http", "headers": [(b"x-real-ip", b"203.0.113.7")], "client": ("10.0.0.1", 1234)})
    assert client_ip(request) == "10.0.0.1"  # not trusted by default
    monkeypatch.setattr(get_settings(), "TRUSTED_CLIENT_IP_HEADER", "x-real-ip")
    assert client_ip(request) == "203.0.113.7"
    no_header = Request({"type": "http", "headers": [], "client": ("10.0.0.1", 1234)})
    assert client_ip(no_header) == "10.0.0.1"
