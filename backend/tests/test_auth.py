"""Authentication tests: registration, login, tokens, profile, rate limiting."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import hash_password, verify_password
from app.models import User
from tests.conftest import register

API = "/api/v1/auth"


def test_register_returns_token_and_user_without_password(client, db_session):
    body = register(client, email="New.User@Example.com")
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "new.user@example.com"  # normalized
    assert "password" not in str(body["user"]) and "hash" not in str(body["user"])

    stored = db_session.scalar(select(User).where(User.email == "new.user@example.com"))
    assert stored.password_hash.startswith("$argon2id$")  # hashed, never plaintext
    assert stored.password_hash != "secret123"


def test_register_rejects_duplicate_email_case_insensitively(client):
    register(client, email="dup@example.com")
    response = client.post(f"{API}/register", json={"email": "DUP@example.com", "password": "secret123", "full_name": "X Y"})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"email": "not-an-email", "password": "secret123", "full_name": "Al"}, "email"),
        ({"email": "a@example.com", "password": "short1", "full_name": "Al"}, "password"),
        ({"email": "a@example.com", "password": "onlyletters", "full_name": "Al"}, "password"),
        ({"email": "a@example.com", "password": "secret123", "full_name": " "}, "full_name"),
    ],
)
def test_register_validates_input(client, payload, field):
    response = client.post(f"{API}/register", json=payload)
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == field


def test_login_success_and_me(client):
    register(client)
    response = client.post(f"{API}/login", json={"email": "ALICE@example.com", "password": "secret123"})
    assert response.status_code == 200
    token = response.json()["access_token"]

    me = client.get(f"{API}/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["full_name"] == "Alice"


def test_login_wrong_password_and_unknown_email_give_same_error(client):
    register(client)
    wrong_password = client.post(f"{API}/login", json={"email": "alice@example.com", "password": "nope12345"})
    unknown_email = client.post(f"{API}/login", json={"email": "ghost@example.com", "password": "nope12345"})
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()  # no hint whether the email exists


@pytest.mark.parametrize("header", [None, "Bearer garbage", "Basic abc"])
def test_protected_endpoint_requires_valid_token(client, header):
    headers = {"Authorization": header} if header else {}
    response = client.get(f"{API}/me", headers=headers)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def _forge(user_id: str, *, secret: str | None = None, minutes: int = 30) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {"sub": user_id, "type": "access", "iat": now, "exp": now + timedelta(minutes=minutes)}
    return jwt.encode(payload, secret or settings.JWT_SECRET_KEY, algorithm="HS256")


def test_expired_and_tampered_tokens_are_rejected(client):
    user_id = register(client)["user"]["id"]
    expired = _forge(user_id, minutes=-1)
    wrong_secret = _forge(user_id, secret="attacker-secret-attacker-secret-attacker")
    for token in (expired, wrong_secret):
        assert client.get(f"{API}/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_update_profile(client, auth_headers):
    response = client.put(f"{API}/me", headers=auth_headers, json={"full_name": "Alice Smith", "target_role": "Full Stack Developer"})
    assert response.status_code == 200
    assert response.json()["target_role"] == "Full Stack Developer"


def test_change_password(client, auth_headers):
    bad = client.post(f"{API}/change-password", headers=auth_headers, json={"current_password": "wrong123", "new_password": "newpass123"})
    assert bad.status_code == 422

    ok = client.post(f"{API}/change-password", headers=auth_headers, json={"current_password": "secret123", "new_password": "newpass123"})
    assert ok.status_code == 200
    assert client.get(f"{API}/me", headers=auth_headers).status_code == 401  # other sessions are signed out
    assert client.get(f"{API}/me", headers={"Authorization": f"Bearer {ok.json()['access_token']}"}).status_code == 200
    assert client.post(f"{API}/login", json={"email": "alice@example.com", "password": "newpass123"}).status_code == 200
    assert client.post(f"{API}/login", json={"email": "alice@example.com", "password": "secret123"}).status_code == 401


def test_delete_account_invalidates_access(client, auth_headers):
    assert client.delete(f"{API}/me", headers=auth_headers).status_code == 204
    assert client.get(f"{API}/me", headers=auth_headers).status_code == 401


def test_login_is_rate_limited(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "AUTH_RATE_LIMIT_PER_MINUTE", 3)
    for _ in range(3):
        client.post(f"{API}/login", json={"email": "x@example.com", "password": "whatever1"})
    response = client.post(f"{API}/login", json={"email": "x@example.com", "password": "whatever1"})
    assert response.status_code == 429
    assert int(response.headers["retry-after"]) > 0


def test_password_hashing_roundtrip():
    hashed = hash_password("correct horse 1")
    assert verify_password("correct horse 1", hashed)
    assert not verify_password("wrong", hashed)
    assert not verify_password("anything", "not-a-hash")
    assert hash_password("same") != hash_password("same")  # random salt each time
