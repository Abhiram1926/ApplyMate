"""Separate portals, roles and sessions: who can sign in where, and how sessions end.

Everything here is enforced by the backend alone; the frontend is never involved.
"""

from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import create_access_token
from app.models import PasswordResetToken, SystemLog, User
from app.services import auth_service
from tests.conftest import make_admin, register

AUTH = "/api/v1/auth"


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def login(client, email, password, *, admin=False, remember=False):
    return client.post(f"{AUTH}/{'admin/login' if admin else 'login'}", json={"email": email, "password": password, "remember_me": remember})


# ---------- registration ----------


def test_registration_always_creates_a_job_seeker_even_if_asked_for_admin(client, db_session):
    body = client.post(f"{AUTH}/register", json={"email": "eve@example.com", "password": "secret123", "full_name": "Eve", "role": "admin"}).json()
    assert body["user"]["role"] == "user"
    assert db_session.scalar(select(User.role).where(User.email == "eve@example.com")) == "user"


def test_registration_checks_the_password_confirmation(client):
    response = client.post(f"{AUTH}/register", json={"email": "eve@example.com", "password": "secret123", "confirm_password": "secret124", "full_name": "Eve"})
    assert response.status_code == 422
    assert "do not match" in response.json()["error"]["message"]


# ---------- two logins ----------


def test_user_and_admin_each_sign_in_on_their_own_portal(client, db_session):
    register(client)
    make_admin(db_session)

    user = login(client, "alice@example.com", "secret123")
    assert user.status_code == 200 and user.json()["user"]["role"] == "user"

    admin = login(client, "admin@example.com", "Admin-pass-123", admin=True)
    assert admin.status_code == 200 and admin.json()["user"]["role"] == "admin"


def test_admin_login_rejects_job_seekers_with_the_same_message_as_a_wrong_password(client, db_session):
    register(client)
    not_admin = login(client, "alice@example.com", "secret123", admin=True)
    wrong = login(client, "nobody@example.com", "whatever1", admin=True)
    assert not_admin.status_code == wrong.status_code == 401
    assert not_admin.json()["error"]["message"] == wrong.json()["error"]["message"] == "Incorrect email or password"


def test_admin_account_on_the_user_login_is_sent_to_the_admin_login(client, db_session):
    make_admin(db_session)
    response = login(client, "admin@example.com", "Admin-pass-123")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "use_admin_login"


def test_invalid_credentials_are_rejected_and_logged_without_secrets(client, db_session):
    register(client)
    assert login(client, "alice@example.com", "wrong-pass1").status_code == 401
    entry = db_session.scalars(select(SystemLog).where(SystemLog.event == "login_failed")).one()
    assert entry.category == "auth" and "wrong password" in entry.message
    assert "wrong-pass1" not in str(entry.message) and "alice@example.com" not in str(entry.message)


def test_deactivated_accounts_cannot_sign_in_and_their_sessions_end(client, db_session, auth_headers):
    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    user.is_active = False
    db_session.commit()
    assert client.get(f"{AUTH}/me", headers=auth_headers).status_code == 401
    response = login(client, "alice@example.com", "secret123")
    assert response.status_code == 401 and "deactivated" in response.json()["error"]["message"]


# ---------- tokens can't cross portals ----------


def test_user_tokens_never_reach_admin_apis_and_admin_tokens_never_reach_user_apis(client, auth_headers, admin_headers):
    assert client.get("/api/v1/admin/dashboard", headers=auth_headers).status_code == 403
    assert client.get("/api/v1/admin/dashboard", headers=admin_headers).status_code == 200
    assert client.get("/api/v1/applications", headers=admin_headers).status_code == 403
    assert client.get("/api/v1/applications", headers=auth_headers).status_code == 200


def test_a_forged_admin_scope_on_a_user_account_is_refused(client, db_session, auth_headers):
    """The role comes from the database, never from the token: even a validly signed token that
    claims the admin portal doesn't make a job seeker an administrator."""
    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    token, _ = create_access_token(user.id, scope="admin", version=user.token_version)
    assert client.get("/api/v1/admin/dashboard", headers=bearer(token)).status_code == 403


def test_a_token_signed_with_another_key_is_refused(client, db_session, auth_headers):
    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    payload = {"sub": str(user.id), "type": "access", "scope": "user", "ver": 0, "iat": datetime.now(UTC), "exp": datetime.now(UTC) + timedelta(hours=1)}
    forged = jwt.encode(payload, "not-the-server-secret-" * 3, algorithm="HS256")
    assert client.get(f"{AUTH}/me", headers=bearer(forged)).status_code == 401


# ---------- sessions ----------


def test_expired_sessions_are_refused(client, db_session, auth_headers, monkeypatch):
    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    monkeypatch.setattr(get_settings(), "ACCESS_TOKEN_EXPIRE_MINUTES", -1)
    expired, _ = create_access_token(user.id, version=user.token_version)
    response = client.get(f"{AUTH}/me", headers=bearer(expired))
    assert response.status_code == 401 and "expired" in response.json()["error"]["message"]


def test_remember_me_gives_a_longer_session(client, db_session):
    register(client)
    make_admin(db_session)
    settings = get_settings()
    assert login(client, "alice@example.com", "secret123").json()["expires_in"] == settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    assert login(client, "alice@example.com", "secret123", remember=True).json()["expires_in"] == settings.REMEMBER_ME_EXPIRE_DAYS * 86400
    assert login(client, "admin@example.com", "Admin-pass-123", admin=True).json()["expires_in"] == settings.ADMIN_TOKEN_EXPIRE_MINUTES * 60


def test_logout_ends_every_session_of_the_account(client):
    register(client)
    phone = login(client, "alice@example.com", "secret123").json()["access_token"]
    laptop = login(client, "alice@example.com", "secret123").json()["access_token"]
    assert client.post(f"{AUTH}/logout", headers=bearer(laptop)).status_code == 204
    assert client.get(f"{AUTH}/me", headers=bearer(laptop)).status_code == 401
    assert client.get(f"{AUTH}/me", headers=bearer(phone)).status_code == 401
    assert login(client, "alice@example.com", "secret123").status_code == 200  # can sign in again


# ---------- forgot / reset password ----------


def test_forgot_password_never_reveals_whether_an_account_exists(client):
    register(client)
    known = client.post(f"{AUTH}/forgot-password", json={"email": "alice@example.com"})
    unknown = client.post(f"{AUTH}/forgot-password", json={"email": "nobody@example.com"})
    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()


def test_forgot_password_emails_a_one_time_link_when_email_is_set_up(client, db_session, monkeypatch):
    register(client)
    sent = []
    monkeypatch.setattr(auth_service.email_service, "email_enabled", lambda: True)
    monkeypatch.setattr(auth_service.email_service, "send_email", lambda to, subject, body: sent.append((to, body)) or True)
    client.post(f"{AUTH}/forgot-password", json={"email": "alice@example.com"})
    assert sent and sent[0][0] == "alice@example.com"
    secret = sent[0][1].split("token=")[1].split()[0]
    stored = db_session.scalars(select(PasswordResetToken)).one()
    assert stored.token_hash != secret  # only the hash is stored

    assert client.post(f"{AUTH}/reset-password", json={"token": secret, "new_password": "brandnew123"}).status_code == 200
    assert login(client, "alice@example.com", "brandnew123").status_code == 200
    assert client.post(f"{AUTH}/reset-password", json={"token": secret, "new_password": "again12345"}).status_code == 422  # one time only


def test_reset_links_expire_and_signs_out_old_sessions(client, db_session, auth_headers):
    user = db_session.scalar(select(User).where(User.email == "alice@example.com"))
    link, _ = auth_service.create_reset_link(db_session, user)
    secret = link.split("token=")[1]
    assert client.post(f"{AUTH}/reset-password", json={"token": secret, "new_password": "brandnew123"}).status_code == 200
    assert client.get(f"{AUTH}/me", headers=auth_headers).status_code == 401  # old sessions are gone

    link, _ = auth_service.create_reset_link(db_session, user)
    token = db_session.scalars(select(PasswordResetToken).where(PasswordResetToken.used_at.is_(None))).one()
    token.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db_session.commit()
    expired = client.post(f"{AUTH}/reset-password", json={"token": link.split("token=")[1], "new_password": "another123"})
    assert expired.status_code == 422 and "expired" in expired.json()["error"]["message"]


# ---------- My Profile ----------


def test_profile_is_private_validated_and_saved(client, auth_headers, other_auth_headers, admin_headers):
    assert client.get("/api/v1/profile", headers=auth_headers).json()["skills"] == []
    saved = client.put(
        "/api/v1/profile",
        headers=auth_headers,
        json={
            "headline": "Full stack developer",
            "skills": ["React", "react", " FastAPI "],
            "linkedin_url": "linkedin.com/in/alice",
            "education": [{"school": "JNTU", "degree": "B.Tech", "start_year": 2020, "end_year": 2024}],
            "experience": [{"company": "Acme", "title": "Intern", "start": "2024-01"}],
            "preferences": {"roles": ["Frontend Developer"], "work_modes": ["remote", "hybrid"], "salary_min": 600000, "salary_currency": "INR"},
        },
    )
    assert saved.status_code == 200
    body = saved.json()
    assert body["skills"] == ["React", "FastAPI"]  # trimmed, duplicates removed
    assert body["linkedin_url"] == "https://linkedin.com/in/alice"
    assert client.get("/api/v1/profile", headers=auth_headers).json()["education"][0]["school"] == "JNTU"
    assert client.get("/api/v1/profile", headers=other_auth_headers).json()["headline"] is None  # Bob sees his own (empty) profile
    assert client.get("/api/v1/profile", headers=admin_headers).status_code == 403  # admins have no job-seeker profile

    bad = client.put("/api/v1/profile", headers=auth_headers, json={"preferences": {"work_modes": ["moon"]}})
    assert bad.status_code == 422
