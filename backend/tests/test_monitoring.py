"""Phase 16: AI usage monitoring, the daily budget, request ids, logs and the health check."""

import json
import logging
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.logging import JsonFormatter, RequestIdFilter, request_id_var
from app.models import AIUsageEvent, ChatMessage, User
from app.services.ai import monitoring
from app.services.ai.errors import AIRateLimitedError, AIUnavailableError
from app.services.ai.provider import GeminiProvider
from tests.test_applications import create_app

AI = "/api/v1/ai"


def events(db_session):
    return db_session.scalars(select(AIUsageEvent).order_by(AIUsageEvent.created_at)).all()


def add_usage(db_session, email, tokens, *, when=None, success=True):
    user = db_session.scalar(select(User).where(User.email == email))
    db_session.add(
        AIUsageEvent(
            user_id=user.id, endpoint="POST /ai/chat", operation="generate_text", model="m", success=success,
            latency_ms=100, total_tokens=tokens, created_at=when or datetime.now(UTC),
        )
    )
    db_session.flush()


# ---------- recording ----------


def test_ai_calls_are_recorded_per_request(client, auth_headers, fake_ai, db_session):
    client.post(f"{AI}/chat", headers=auth_headers, json={"message": "hello", "use_documents": False})
    [event] = events(db_session)
    assert event.endpoint == "POST /ai/chat"
    assert event.operation == "generate_text" and event.success is True
    assert (event.prompt_tokens, event.output_tokens, event.total_tokens) == (40, 20, 60)
    assert event.latency_ms >= 0


def test_failed_ai_calls_are_recorded_even_though_the_request_is_rolled_back(client, auth_headers, fake_ai, db_session):
    fake_ai.text_responses.append(AIUnavailableError())
    response = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "hello", "use_documents": False})
    assert response.status_code == 503
    [event] = events(db_session)
    assert event.success is False and event.error_code == "AIUnavailableError"
    assert db_session.scalars(select(ChatMessage)).all() == []  # the half conversation was NOT saved with it


def test_embeddings_from_indexing_are_recorded(client, auth_headers, fake_ai, db_session):
    create_app(client, auth_headers, job_description="We need React and TypeScript developers.")
    [event] = events(db_session)
    assert event.endpoint == "POST /applications"
    assert event.operation == "embed" and event.model == "fake-embedding" and event.items >= 1


def test_requests_without_ai_calls_store_nothing(client, auth_headers, db_session):
    create_app(client, auth_headers)  # no AI configured: indexing is skipped
    client.get("/api/v1/applications", headers=auth_headers)
    assert events(db_session) == []


def test_real_provider_measures_success_and_failure():
    from google.genai import errors as genai_errors

    provider = GeminiProvider.__new__(GeminiProvider)  # no network client needed for _guard
    provider.model_name = "gemini-test"
    bucket = monitoring.start_collecting()

    usage = SimpleNamespace(prompt_token_count=11, candidates_token_count=5, total_token_count=16)
    provider._guard(lambda: SimpleNamespace(usage_metadata=usage), operation="generate_text")

    def quota_exceeded():
        raise genai_errors.APIError(429, {"error": {"message": "quota"}})

    with pytest.raises(AIRateLimitedError):
        provider._guard(quota_exceeded, operation="embed", model="emb", items=3)

    assert bucket[0] | {"latency_ms": 0} == {
        "operation": "generate_text", "model": "gemini-test", "success": True, "error_code": None, "latency_ms": 0,
        "prompt_tokens": 11, "output_tokens": 5, "total_tokens": 16, "items": None,
    }
    assert bucket[1]["success"] is False and bucket[1]["error_code"] == "AIRateLimitedError:429"
    assert bucket[1]["model"] == "emb" and bucket[1]["items"] == 3


# ---------- daily budget ----------


def test_daily_token_budget_blocks_further_ai_calls(client, auth_headers, fake_ai, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "AI_DAILY_TOKEN_LIMIT_PER_USER", 1000)
    add_usage(db_session, "alice@example.com", 400, when=datetime.now(UTC) - timedelta(days=1))  # yesterday: doesn't count
    add_usage(db_session, "alice@example.com", 999)
    assert client.post(f"{AI}/chat", headers=auth_headers, json={"message": "hi", "use_documents": False}).status_code == 200

    # That call used 60 more tokens: 1059 >= 1000, so the next one is refused before reaching the AI.
    calls_before = len(fake_ai.calls)
    response = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "hi again", "use_documents": False})
    assert response.status_code == 429
    assert response.json()["error"]["code"] == "ai_budget_exceeded"
    assert len(fake_ai.calls) == calls_before


def test_budget_is_per_user_and_can_be_disabled(client, auth_headers, other_auth_headers, fake_ai, db_session, monkeypatch):
    monkeypatch.setattr(get_settings(), "AI_DAILY_TOKEN_LIMIT_PER_USER", 100)
    add_usage(db_session, "alice@example.com", 500)
    assert client.post(f"{AI}/chat", headers=other_auth_headers, json={"message": "hi", "use_documents": False}).status_code == 200
    monkeypatch.setattr(get_settings(), "AI_DAILY_TOKEN_LIMIT_PER_USER", 0)
    assert client.post(f"{AI}/chat", headers=auth_headers, json={"message": "hi", "use_documents": False}).status_code == 200


# ---------- usage summary ----------


def test_usage_summary(client, auth_headers, admin_headers, fake_ai, db_session):
    client.post(f"{AI}/chat", headers=auth_headers, json={"message": "one", "use_documents": False})
    fake_ai.text_responses.append(AIUnavailableError())
    client.post(f"{AI}/chat", headers=auth_headers, json={"message": "two", "use_documents": False})
    body = client.get("/api/v1/admin/ai-usage", headers=admin_headers).json()
    assert body["totals"]["calls"] == 2 and body["totals"]["errors"] == 1
    assert body["totals"]["error_rate"] == 0.5
    assert body["totals"]["total_tokens"] == 60 and body["tokens_today"] == 60
    assert body["totals"]["p95_latency_ms"] is not None
    assert body["by_endpoint"] == [{"name": "POST /ai/chat", "calls": 2, "errors": 1, "total_tokens": 60, "avg_latency_ms": body["by_endpoint"][0]["avg_latency_ms"]}]
    assert body["daily"][0]["calls"] == 2
    assert body["recent_errors"][0]["error_code"] == "AIUnavailableError"
    assert body["daily_token_limit"] == get_settings().AI_DAILY_TOKEN_LIMIT_PER_USER


def test_usage_summary_when_empty_and_validation(client, admin_headers):
    body = client.get("/api/v1/admin/ai-usage", headers=admin_headers).json()
    assert body["totals"] == {"calls": 0, "errors": 0, "error_rate": None, "total_tokens": 0, "avg_latency_ms": None, "p95_latency_ms": None}
    assert client.get("/api/v1/admin/ai-usage", headers=admin_headers, params={"days": 365}).status_code == 422


# ---------- request ids, logs, health ----------


def test_every_response_has_a_request_id(client):
    generated = client.get("/api/v1/health").headers["x-request-id"]
    assert len(generated) == 32
    assert client.get("/api/v1/health", headers={"X-Request-ID": "trace-abc-12345"}).headers["x-request-id"] == "trace-abc-12345"
    unsafe = client.get("/api/v1/health", headers={"X-Request-ID": "bad id\nwith newline"}).headers["x-request-id"]
    assert unsafe != "bad id\nwith newline" and len(unsafe) == 32  # log injection is impossible


def test_requests_are_logged_with_id_and_without_query_strings(client, auth_headers, caplog):
    with caplog.at_level(logging.INFO, logger="applymate.request"):
        response = client.get("/api/v1/applications?search=secret-company", headers=auth_headers)
    record = next(r for r in caplog.records if r.name == "applymate.request" and r.path == "/api/v1/applications")
    assert record.status == 200 and record.duration_ms >= 0
    assert "secret-company" not in record.getMessage()
    assert response.headers["x-request-id"]


def test_json_log_format():
    token = request_id_var.set("req-123")
    try:
        record = logging.LogRecord("applymate.test", logging.INFO, __file__, 1, "hello %s", ("world",), None)
        RequestIdFilter().filter(record)
        entry = json.loads(JsonFormatter().format(record))
    finally:
        request_id_var.reset(token)
    assert entry["message"] == "hello world" and entry["request_id"] == "req-123" and entry["level"] == "INFO"


def test_public_health_reveals_nothing_and_admins_see_the_details(client, admin_headers, monkeypatch):
    assert client.get("/api/v1/health").json() == {"status": "ok"}  # no database / AI / environment details
    from app.services import admin_service

    monkeypatch.setattr(admin_service.httpx, "get", lambda *a, **k: type("R", (), {"status_code": 200})())
    checks = client.get("/api/v1/admin/system-status", headers=admin_headers).json()["checks"]
    assert checks["pgvector"]["ok"]  # the test database has the extension
    assert checks["ai_service"]["detail"] == "Not configured"  # tests never use a real key


def test_unexpected_provider_errors_record_the_cause_class():
    provider = GeminiProvider.__new__(GeminiProvider)
    provider.model_name = "gemini-test"
    bucket = monitoring.start_collecting()

    def broken_network():
        raise ConnectionResetError("details that are not stored")

    with pytest.raises(AIUnavailableError):
        provider._guard(broken_network, operation="generate_text")
    assert bucket[0]["error_code"] == "AIUnavailableError:ConnectionResetError"


def test_gemini_tls_uses_a_ca_bundle_on_linux_and_the_os_store_elsewhere(monkeypatch):
    import ssl

    from app.services.ai import provider as provider_module

    monkeypatch.delenv("SSL_CERT_FILE", raising=False)
    monkeypatch.delenv("SSL_CERT_DIR", raising=False)
    monkeypatch.setattr(provider_module.platform, "system", lambda: "Linux")
    args = provider_module.tls_client_args()
    context = args["verify"]
    assert isinstance(context, ssl.SSLContext)
    assert context.verify_mode == ssl.CERT_REQUIRED and context.check_hostname  # verification stays ON
    assert context.cert_store_stats()["x509_ca"] > 100  # Mozilla's root certificates are loaded

    monkeypatch.setattr(provider_module.platform, "system", lambda: "Windows")
    assert provider_module.tls_client_args() is None
    monkeypatch.setattr(provider_module.platform, "system", lambda: "Linux")
    monkeypatch.setenv("SSL_CERT_FILE", "/custom/ca.pem")
    assert provider_module.tls_client_args() is None  # an operator's explicit choice wins


def test_gemini_client_receives_the_tls_settings(monkeypatch):
    from app.services.ai import provider as provider_module

    monkeypatch.setattr(provider_module.platform, "system", lambda: "Linux")
    monkeypatch.delenv("SSL_CERT_FILE", raising=False)
    monkeypatch.delenv("SSL_CERT_DIR", raising=False)
    gemini = provider_module.GeminiProvider("test-key", "gemini-test", 30)  # no network call on construction
    assert gemini._client._api_client._http_options.client_args["verify"] is not None


def test_invalid_gemini_key_gives_users_a_friendly_error(client, monkeypatch):
    from app.services.ai.provider import get_ai_provider

    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", "AIza–broken")
    with pytest.raises(AIUnavailableError, match="aren't available right now"):  # users get no configuration hints
        get_ai_provider()


def _api_error(code):
    from google.genai import errors as genai_errors

    return genai_errors.APIError(code, {"error": {"message": "test"}})


def test_temporary_google_errors_are_retried(monkeypatch):
    from app.services.ai import provider as provider_module

    sleeps = []
    monkeypatch.setattr(provider_module.time, "sleep", sleeps.append)
    gemini = GeminiProvider.__new__(GeminiProvider)
    gemini.model_name = "gemini-test"
    bucket = monitoring.start_collecting()
    answers = [_api_error(503), _api_error(503), SimpleNamespace(usage_metadata=None)]

    def flaky():
        answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    assert gemini._guard(flaky, operation="generate_text") is not None
    assert len(sleeps) == 2 and sleeps[0] < sleeps[1]  # growing pauses
    assert [event["success"] for event in bucket] == [False, False, True]  # every attempt is monitored


def test_retries_give_up_and_permanent_errors_are_not_retried(monkeypatch):
    from app.services.ai import provider as provider_module

    sleeps = []
    monkeypatch.setattr(provider_module.time, "sleep", sleeps.append)
    gemini = GeminiProvider.__new__(GeminiProvider)
    gemini.model_name = "gemini-test"
    monitoring.start_collecting()

    def always(code):
        def request():
            raise _api_error(code)
        return request

    with pytest.raises(AIUnavailableError):
        gemini._guard(always(503), operation="generate_text")
    assert len(sleeps) == len(provider_module.RETRY_DELAYS_SECONDS)

    sleeps.clear()
    with pytest.raises(AIRateLimitedError):
        gemini._guard(always(429), operation="generate_text")  # quota: retrying can't help
    assert sleeps == []


def _gemini_with_fake_client(monkeypatch, fail_models, *, fallback="gemini-backup"):
    """A GeminiProvider whose client returns 503 for every model in fail_models."""
    from app.services.ai import provider as provider_module

    monkeypatch.setattr(provider_module.time, "sleep", lambda seconds: None)
    calls = []

    def generate_content(*, model, contents, config):
        calls.append(model)
        if model in fail_models:
            raise _api_error(503)
        return SimpleNamespace(text='{"ok": true}', usage_metadata=None)

    gemini = GeminiProvider.__new__(GeminiProvider)
    gemini.model_name = "gemini-main"
    gemini.fallback_model = fallback
    gemini._client = SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
    return gemini, calls


def test_overloaded_model_falls_back_to_the_backup_model(monkeypatch):
    from app.services.ai import provider as provider_module

    gemini, calls = _gemini_with_fake_client(monkeypatch, {"gemini-main"})
    bucket = monitoring.start_collecting()
    response, model = gemini._call(contents="hi", config=None, operation="generate_json")
    assert model == "gemini-backup" and response.text
    assert calls == ["gemini-main"] * (len(provider_module.RETRY_DELAYS_SECONDS) + 1) + ["gemini-backup"]
    assert [event["model"] for event in bucket][-1] == "gemini-backup"  # monitoring shows which model answered


def test_no_backup_for_chat_tools_or_permanent_errors(monkeypatch):
    gemini, calls = _gemini_with_fake_client(monkeypatch, {"gemini-main"})
    monitoring.start_collecting()
    with pytest.raises(AIUnavailableError):
        gemini._call(contents="hi", config=None, operation="generate_with_tools", allow_fallback=False)
    assert "gemini-backup" not in calls

    gemini, calls = _gemini_with_fake_client(monkeypatch, {"gemini-main", "gemini-backup"})
    with pytest.raises(AIUnavailableError):  # both overloaded: the friendly error, as before
        gemini._call(contents="hi", config=None, operation="generate_json")

    gemini, calls = _gemini_with_fake_client(monkeypatch, set())
    gemini._client.models.generate_content = lambda **_: (_ for _ in ()).throw(_api_error(404))
    with pytest.raises(AIUnavailableError):  # a wrong model name is not "overloaded": no backup
        gemini._call(contents="hi", config=None, operation="generate_json")
