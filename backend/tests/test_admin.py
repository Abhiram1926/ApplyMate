"""Admin portal API: access control on every route, real numbers, safeguards, privacy."""

import re
import uuid

import pytest
from sqlalchemy import select

from app.main import app
from app.models import RequestLog, SystemLog, User
from tests.conftest import register
from tests.test_applications import create_app

ADMIN = "/api/v1/admin"


def admin_routes():
    for path, operations in app.openapi()["paths"].items():
        if path.startswith(ADMIN):
            for method in operations:
                yield method.upper(), path


def test_admin_route_inventory():
    assert len(set(admin_routes())) >= 15


@pytest.mark.parametrize(("method", "path"), sorted(set(admin_routes())))
def test_every_admin_route_refuses_job_seekers(client, auth_headers, method, path):
    """A normal user must never reach an admin API, whatever URL they type."""
    concrete = re.sub(r"\{[^}]+\}", str(uuid.uuid4()), path)
    response = client.request(method, concrete, headers=auth_headers, json={}, params={"kind": "users"})
    assert response.status_code == 403, f"{method} {path} answered {response.status_code} to a job seeker"


# ---------- dashboard numbers come from real rows ----------


def test_dashboard_counts_real_records(client, auth_headers, other_auth_headers, admin_headers, db_session):
    create_app(client, auth_headers)
    create_app(client, auth_headers, job_title="Backend Developer", status="offer")
    create_app(client, other_auth_headers, status="wishlist")
    bob = db_session.scalar(select(User).where(User.email == "bob@example.com"))
    bob.is_active = False
    db_session.commit()

    body = client.get(f"{ADMIN}/dashboard", headers=admin_headers).json()
    cards = body["cards"]
    assert cards["total_users"] == 2  # job seekers only, not the admin
    assert (cards["active_users"], cards["inactive_users"]) == (1, 1)
    assert cards["total_applications"] == 3
    assert cards["applications_submitted"] == 2  # wishlist isn't submitted
    assert cards["offers_received"] == 1
    assert body["registrations_daily"][-1]["count"] == 2
    assert {row["status"]: row["count"] for row in body["applications_by_status"]}["offer"] == 1
    assert {u["email"] for u in body["recent_users"]} == {"alice@example.com", "bob@example.com"}


# ---------- user management ----------


def test_user_list_search_filter_and_no_secrets(client, auth_headers, other_auth_headers, admin_headers):
    create_app(client, auth_headers)
    everyone = client.get(f"{ADMIN}/users", headers=admin_headers).json()
    assert everyone["total"] == 3  # alice, bob, the admin
    assert "password_hash" not in str(everyone) and "token_version" not in str(everyone)

    found = client.get(f"{ADMIN}/users", headers=admin_headers, params={"search": "ALI"}).json()
    assert [u["email"] for u in found["items"]] == ["alice@example.com"]
    assert found["items"][0]["applications"] == 1

    only_users = client.get(f"{ADMIN}/users", headers=admin_headers, params={"role": "user", "status": "active"}).json()
    assert only_users["total"] == 2


def test_user_detail_shows_counts_not_content(client, auth_headers, admin_headers, db_session):
    create_app(client, auth_headers, notes="My private note about the recruiter")
    alice = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    detail = client.get(f"{ADMIN}/users/{alice.id}", headers=admin_headers).json()
    assert detail["applications"] == 1
    assert "private note" not in str(detail)


def test_deactivating_signs_the_user_out_and_is_audited(client, auth_headers, admin_headers, db_session):
    alice = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    response = client.patch(f"{ADMIN}/users/{alice.id}/status", headers=admin_headers, json={"is_active": False})
    assert response.status_code == 200 and response.json()["is_active"] is False
    assert client.get("/api/v1/applications", headers=auth_headers).status_code == 401
    assert db_session.scalars(select(SystemLog).where(SystemLog.event == "user_deactivated")).one()

    client.patch(f"{ADMIN}/users/{alice.id}/status", headers=admin_headers, json={"is_active": True})
    assert client.post("/api/v1/auth/login", json={"email": "alice@example.com", "password": "secret123"}).status_code == 200


def test_admins_cannot_lock_themselves_out(client, admin_headers, db_session):
    admin = db_session.scalar(select(User).where(User.role == "admin"))
    assert client.patch(f"{ADMIN}/users/{admin.id}/status", headers=admin_headers, json={"is_active": False}).status_code == 403
    assert client.request("DELETE", f"{ADMIN}/users/{admin.id}", headers=admin_headers, json={"confirm_email": admin.email}).status_code == 403


def test_delete_needs_the_typed_email_and_removes_everything(client, auth_headers, admin_headers, db_session):
    create_app(client, auth_headers)
    alice = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    wrong = client.request("DELETE", f"{ADMIN}/users/{alice.id}", headers=admin_headers, json={"confirm_email": "someone@else.com"})
    assert wrong.status_code == 422
    assert client.request("DELETE", f"{ADMIN}/users/{alice.id}", headers=admin_headers, json={"confirm_email": "Alice@Example.com"}).status_code == 204
    assert db_session.get(User, alice.id) is None
    log = db_session.scalars(select(SystemLog).where(SystemLog.event == "user_deleted")).one()
    assert "alice@" not in log.message and "@example.com" in log.message  # only the domain is kept


def test_admin_reset_link_works_once(client, auth_headers, admin_headers, db_session):
    alice = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    link = client.post(f"{ADMIN}/users/{alice.id}/reset-link", headers=admin_headers).json()["reset_url"]
    secret = link.split("token=")[1]
    assert client.post("/api/v1/auth/reset-password", json={"token": secret, "new_password": "fresh12345"}).status_code == 200
    assert client.post("/api/v1/auth/login", json={"email": "alice@example.com", "password": "fresh12345"}).status_code == 200


# ---------- overviews: aggregates only ----------


def test_applications_and_resumes_overviews_are_aggregates(client, auth_headers, admin_headers):
    create_app(client, auth_headers, job_title="frontend developer ", notes="secret salary expectations")
    create_app(client, auth_headers, job_title="Frontend Developer", status="interview")
    apps = client.get(f"{ADMIN}/applications", headers=admin_headers).json()
    assert apps["total"] == 2
    assert apps["top_job_titles"][0] == {"title": "Frontend Developer", "count": 2}
    assert apps["engagement"]["users_with_applications"] == 1
    assert "secret salary" not in str(apps)
    resumes = client.get(f"{ADMIN}/resumes", headers=admin_headers).json()
    assert resumes["total"] == 0 and resumes["users_with_resumes"] == 0


def test_ai_usage_is_platform_wide(client, auth_headers, other_auth_headers, admin_headers, fake_ai):
    client.post("/api/v1/ai/chat", headers=auth_headers, json={"message": "one", "use_documents": False})
    client.post("/api/v1/ai/chat", headers=other_auth_headers, json={"message": "two", "use_documents": False})
    body = client.get(f"{ADMIN}/ai-usage", headers=admin_headers).json()
    assert body["totals"]["calls"] == 2
    assert {u["email"] for u in body["top_users"]} == {"alice@example.com", "bob@example.com"}
    assert client.get(f"{ADMIN}/ai-usage", headers=admin_headers, params={"days": 365}).status_code == 422


# ---------- monitoring ----------


def test_requests_are_logged_for_api_monitoring_without_ids_or_queries(client, auth_headers, admin_headers, db_session):
    created = create_app(client, auth_headers)
    client.get(f"/api/v1/applications/{created['id']}", headers=auth_headers, params={"q": "private search"})
    routes = {row.route for row in db_session.scalars(select(RequestLog))}
    assert "/api/v1/applications/{application_id}" in routes
    assert not any(created["id"] in route or "private" in route for route in routes)

    body = client.get(f"{ADMIN}/api-monitoring", headers=admin_headers).json()
    assert body["totals"]["requests"] >= 3
    assert any(e["route"] == "/api/v1/applications/{application_id}" for e in body["endpoints"])


def test_system_status_database_and_logs_for_admins(client, admin_headers, monkeypatch):
    from app.services import admin_service

    monkeypatch.setattr(admin_service.httpx, "get", lambda *a, **k: type("R", (), {"status_code": 200})())
    status = client.get(f"{ADMIN}/system-status", headers=admin_headers).json()
    assert status["checks"]["database"]["ok"] is True
    assert status["checks"]["frontend"]["ok"] is True
    assert {"backend", "authentication", "ai_service", "email"} <= set(status["checks"])

    database = client.get(f"{ADMIN}/database", headers=admin_headers).json()
    assert database["connected"] and database["database_size_bytes"] > 0
    assert any(t["name"] == "users" for t in database["tables"])

    client.post("/api/v1/auth/login", json={"email": "ghost@example.com", "password": "nope12345"})
    logs = client.get(f"{ADMIN}/logs", headers=admin_headers, params={"category": "auth"}).json()
    assert any(item["event"] == "login_failed" for item in logs["items"])
    assert "nope12345" not in str(logs) and "ghost@example.com" not in str(logs)


def test_api_keys_never_leave_the_server(client, admin_headers, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", "AIza-very-secret-key")
    for path in ("/settings", "/system-status", "/ai-usage"):
        assert "AIza-very-secret-key" not in client.get(f"{ADMIN}{path}", headers=admin_headers).text


# ---------- settings are really enforced ----------


def test_settings_close_registration_pause_ai_and_show_an_announcement(client, auth_headers, admin_headers, fake_ai):
    saved = client.put(f"{ADMIN}/settings", headers=admin_headers, json={"registration_open": False, "ai_features_enabled": False, "user_announcement": " Maintenance tonight at 10pm "}).json()
    assert saved["settings"]["registration_open"] is False

    blocked = client.post("/api/v1/auth/register", json={"email": "new@example.com", "password": "secret123", "full_name": "New"})
    assert blocked.status_code == 403
    paused = client.post("/api/v1/ai/chat", headers=auth_headers, json={"message": "hi", "use_documents": False})
    assert paused.status_code == 503 and "paused" in paused.json()["error"]["message"]
    assert client.get("/api/v1/platform/notice", headers=auth_headers).json() == {"announcement": "Maintenance tonight at 10pm"}

    client.put(f"{ADMIN}/settings", headers=admin_headers, json={"registration_open": True, "ai_features_enabled": True, "ai_daily_token_limit_per_user": 0})
    assert client.post("/api/v1/ai/chat", headers=auth_headers, json={"message": "hi", "use_documents": False}).status_code == 200


def test_reports_and_csv_export(client, auth_headers, admin_headers):
    create_app(client, auth_headers)
    report = client.get(f"{ADMIN}/reports", headers=admin_headers).json()
    assert report["new_users"]["current"] == 1 and report["new_applications"]["current"] == 1
    export = client.get(f"{ADMIN}/reports/export", headers=admin_headers, params={"kind": "users"})
    assert export.status_code == 200 and export.headers["content-type"].startswith("text/csv")
    assert "alice@example.com" in export.text and "password" not in export.text.lower()


def test_new_users_still_register_as_job_seekers(client):
    assert register(client, email="carol@example.com", name="Carol")["user"]["role"] == "user"


def test_create_admin_command(db_session, monkeypatch):
    """The command creates admins, never silently converts a job seeker, and needs a strong password."""
    from contextlib import contextmanager

    from app.scripts import create_admin

    @contextmanager
    def test_session():
        yield db_session

    monkeypatch.setattr(create_admin, "SessionLocal", test_session)
    monkeypatch.setenv("ADMIN_PASSWORD", "Strong-admin-pass-1")
    assert create_admin.main(["--email", "Boss@Example.com", "--name", "Boss"]) == 0
    boss = db_session.scalar(select(User).where(User.email == "boss@example.com"))
    assert boss.role == "admin" and boss.password_hash != "Strong-admin-pass-1"

    db_session.add(User(email="seeker@example.com", full_name="Seeker", password_hash="x", role="user"))
    db_session.commit()
    with pytest.raises(SystemExit, match="job-seeker account"):
        create_admin.main(["--email", "seeker@example.com", "--name", "Seeker"])

    monkeypatch.setenv("ADMIN_PASSWORD", "short1")
    with pytest.raises(SystemExit):
        create_admin.main(["--email", "other@example.com", "--name", "Other"])
