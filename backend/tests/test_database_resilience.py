"""A flaky network must not break requests: host lookups are retried, and an unreachable
database gives a clear 503 (with CORS headers) instead of a confusing 500."""

import socket

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.database import session as db_session
from app.main import create_app

HOST = "ep-example.neon.tech"


@pytest.fixture(autouse=True)
def no_sleep_and_fresh_memory(monkeypatch):
    monkeypatch.setattr(db_session.time, "sleep", lambda seconds: None)
    monkeypatch.setattr(db_session, "_last_good_address", {})


def fake_lookup(monkeypatch, answers):
    """getaddrinfo that fails ('router refused') or answers, in the given order."""
    calls = []

    def getaddrinfo(host, port, type=0):
        calls.append(host)
        answer = answers.pop(0) if answers else "fail"
        if answer == "fail":
            raise socket.gaierror(11001, "getaddrinfo failed")
        return [(socket.AF_INET6, socket.SOCK_STREAM, 6, "", ("2406:da18::1", port, 0, 0)), (socket.AF_INET, socket.SOCK_STREAM, 6, "", (answer, port))]

    monkeypatch.setattr(db_session.socket, "getaddrinfo", getaddrinfo)
    return calls


def test_lookup_retries_refusals_and_prefers_ipv4(monkeypatch):
    calls = fake_lookup(monkeypatch, ["fail", "fail", "18.0.0.1"])
    assert db_session.resolve_host(HOST) == "18.0.0.1"
    assert len(calls) == 3


def test_last_good_address_is_used_when_every_retry_fails(monkeypatch):
    fake_lookup(monkeypatch, ["18.0.0.1"])
    assert db_session.resolve_host(HOST) == "18.0.0.1"
    calls = fake_lookup(monkeypatch, [])  # the router now refuses everything
    assert db_session.resolve_host(HOST) == "18.0.0.1"
    assert len(calls) == len(db_session.DNS_RETRY_DELAYS) + 1


def test_connect_passes_the_address_but_keeps_the_host_name(monkeypatch):
    fake_lookup(monkeypatch, ["18.0.0.1"])
    params = {"host": HOST, "port": 5432, "dbname": "app"}
    db_session._connect_with_reliable_lookup(None, None, (), params)
    assert params["host"] == HOST and params["hostaddr"] == "18.0.0.1"

    for host in ("127.0.0.1", "/var/run/postgresql", "a.example,b.example"):  # nothing to look up
        params = {"host": host}
        db_session._connect_with_reliable_lookup(None, None, (), params)
        assert "hostaddr" not in params


def test_unreachable_database_is_a_clear_503_the_browser_can_read():
    app = create_app()

    @app.get("/boom")
    def boom():
        raise OperationalError("SELECT 1", {}, Exception("failed to resolve host 'x': getaddrinfo failed"))

    origin = "http://localhost:5173"
    response = TestClient(app, raise_server_exceptions=False).get("/boom", headers={"Origin": origin})
    assert response.status_code == 503
    assert response.json()["error"] == {"code": "service_unavailable", "message": "We are experiencing temporary technical difficulties. Please try again shortly.", "details": None}
    assert "getaddrinfo" not in response.text  # no internals sent to the browser
    assert response.headers.get("access-control-allow-origin") == origin
