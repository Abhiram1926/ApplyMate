"""AI resume analysis / job match tests, using a FAKE provider (no real Gemini calls)."""

import pytest

from app.core.config import get_settings
from app.services.ai.errors import AIRateLimitedError, AIUnavailableError
from app.services.ai.privacy import prepare_text, redact_personal_info
from app.services.ai.provider import translate_api_error
from app.services.ai.schemas import KeywordItem, RequirementMatch, keyword_score, requirement_score
from tests.fake_ai import sample_job_match, sample_resume_analysis
from tests.test_resumes import make_pdf, upload

AI = "/api/v1/ai"
JD = (
    "We are hiring a Frontend Developer with strong React and TypeScript skills, experience with REST APIs, "
    "and familiarity with Docker. Contact hr@company.example or +91 98765 43210."
)
RESUME_TEXT = "Jane Doe jane.doe@example.com +1 (555) 123-4567 linkedin.com/in/janedoe React JavaScript REST APIs"


@pytest.fixture
def resume(client, auth_headers):
    return upload(client, auth_headers, make_pdf(RESUME_TEXT)).json()


# ---------- scoring (pure functions) ----------


def test_keyword_score_is_weighted():
    keywords = [
        KeywordItem(keyword="A", importance="high", found_in_resume=True, evidence=""),  # 3 of 3
        KeywordItem(keyword="B", importance="high", found_in_resume=False, evidence=""),  # 0 of 3
        KeywordItem(keyword="C", importance="medium", found_in_resume=True, evidence=""),  # 2 of 2
        KeywordItem(keyword="D", importance="low", found_in_resume=False, evidence=""),  # 0 of 1
    ]
    breakdown = keyword_score(keywords)
    assert (breakdown["matched_weight"], breakdown["total_weight"], breakdown["score"]) == (5, 9, 56)
    assert breakdown["by_importance"]["high"] == {"found": 1, "total": 2}
    assert keyword_score([])["score"] is None


def test_requirement_score_gives_partial_credit():
    reqs = [
        RequirementMatch(requirement="A", category="must_have", status="met", evidence=""),  # 2 of 2
        RequirementMatch(requirement="B", category="must_have", status="partial", evidence=""),  # 1 of 2
        RequirementMatch(requirement="C", category="nice_to_have", status="missing", evidence=""),  # 0 of 1
    ]
    assert requirement_score(reqs)["score"] == 60  # 3 / 5


# ---------- privacy ----------


def test_personal_info_is_redacted():
    redacted = redact_personal_info(RESUME_TEXT)
    assert "jane.doe@example.com" not in redacted and "[email]" in redacted
    assert "555" not in redacted and "[phone]" in redacted
    assert "linkedin.com" not in redacted and "[link]" in redacted
    assert "React JavaScript" in redacted  # skills are kept
    assert "2026" in redact_personal_info("Graduated 2026")  # years aren't phone numbers


def test_prepare_text_truncates():
    assert prepare_text("x" * 100, max_chars=10).endswith("[...truncated]")


# ---------- endpoint behaviour ----------


def test_resume_analysis_scores_stores_and_redacts(client, auth_headers, resume, fake_ai):
    fake_ai.json_responses.append(sample_resume_analysis())
    response = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD})
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["match_score"] == 56  # computed by OUR formula from the fake keywords (5/9)
    assert body["result"]["score_breakdown"]["total_weight"] == 9
    assert "not an ATS score" in body["result"]["disclaimer"]
    assert body["resume_id"] == resume["id"]  # default resume used automatically
    assert body["total_tokens"] == 150
    assert body["cached"] is False

    sent = fake_ai.calls[0]["prompt"]
    assert "jane.doe@example.com" not in sent and "hr@company.example" not in sent
    assert "98765" not in sent
    assert "<job_description>" in sent and "React" in sent

    history = client.get(f"{AI}/analyses", headers=auth_headers).json()
    assert history["total"] == 1 and "result" not in history["items"][0]


def test_identical_request_reuses_cached_result(client, auth_headers, resume, fake_ai):
    fake_ai.json_responses.append(sample_resume_analysis())
    first = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD}).json()
    # Same JD with different spacing/case -> same hash -> no second AI call.
    second = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": "  " + JD.upper()}).json()
    assert second["id"] == first["id"] and second["cached"] is True
    assert len(fake_ai.calls) == 1

    fake_ai.json_responses.append(sample_resume_analysis())
    forced = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD, "force": True}).json()
    assert forced["id"] != first["id"] and len(fake_ai.calls) == 2


def test_job_match_uses_application_description(client, auth_headers, resume, fake_ai):
    application = client.post(
        "/api/v1/applications", headers=auth_headers, json={"company_name": "Acme", "job_title": "Frontend Dev", "job_description": JD}
    ).json()
    fake_ai.json_responses.append(sample_job_match())
    response = client.post(f"{AI}/job-match", headers=auth_headers, json={"application_id": application["id"]})
    body = response.json()
    assert response.status_code == 200
    assert body["title"] == "Frontend Dev @ Acme"
    assert body["match_score"] == 60
    assert body["analysis_type"] == "job_match"

    by_app = client.get(f"{AI}/analyses", headers=auth_headers, params={"application_id": application["id"]}).json()
    assert by_app["total"] == 1


@pytest.mark.parametrize(
    ("payload", "status", "message"),
    [
        ({}, 422, "job description"),
        ({"job_description": "too short"}, 400, "too short"),
    ],
)
def test_input_validation(client, auth_headers, resume, fake_ai, payload, status, message):
    response = client.post(f"{AI}/resume-analysis", headers=auth_headers, json=payload)
    assert response.status_code == status
    assert message in response.json()["error"]["message"].lower()
    assert fake_ai.calls == []  # never paid for an AI call with bad input


def test_requires_a_resume(client, auth_headers, fake_ai):
    response = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD})
    assert response.status_code == 400
    assert "Upload a resume first" in response.json()["error"]["message"]


@pytest.mark.parametrize(
    ("error", "status", "code"),
    [(AIRateLimitedError(), 429, "ai_rate_limited"), (AIUnavailableError(), 503, "ai_unavailable")],
)
def test_provider_errors_become_friendly_responses(client, auth_headers, resume, fake_ai, error, status, code):
    fake_ai.json_responses.append(error)
    response = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD})
    assert response.status_code == status
    assert response.json()["error"]["code"] == code
    assert client.get(f"{AI}/analyses", headers=auth_headers).json()["total"] == 0  # nothing stored on failure


def test_ai_not_configured(client, auth_headers, resume, monkeypatch):
    monkeypatch.setattr(get_settings(), "GEMINI_API_KEY", None)
    response = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "ai_not_configured"
    assert client.get(f"{AI}/status", headers=auth_headers).json()["configured"] is False


def test_ai_endpoints_are_rate_limited_per_user(client, auth_headers, resume, fake_ai, monkeypatch):
    monkeypatch.setattr(get_settings(), "AI_RATE_LIMIT_PER_MINUTE", 1)
    fake_ai.json_responses.append(sample_resume_analysis())
    assert client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD}).status_code == 200
    assert client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD}).status_code == 429


def test_analyses_are_private(client, auth_headers, other_auth_headers, resume, fake_ai):
    fake_ai.json_responses.append(sample_resume_analysis())
    analysis = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD}).json()
    assert client.get(f"{AI}/analyses/{analysis['id']}", headers=other_auth_headers).status_code == 404
    assert client.delete(f"{AI}/analyses/{analysis['id']}", headers=other_auth_headers).status_code == 404
    # Bob can't analyze Alice's resume by id either.
    response = client.post(f"{AI}/resume-analysis", headers=other_auth_headers, json={"resume_id": resume["id"], "job_description": JD})
    assert response.status_code == 404
    assert client.delete(f"{AI}/analyses/{analysis['id']}", headers=auth_headers).status_code == 204


@pytest.mark.parametrize(("code", "expected"), [(429, AIRateLimitedError), (404, AIUnavailableError), (503, AIUnavailableError)])
def test_gemini_error_translation(code, expected):
    from google.genai import errors

    api_error = errors.APIError(code, {"error": {"message": "provider detail", "status": "X"}})
    translated = translate_api_error(api_error)
    assert isinstance(translated, expected)
    assert "provider detail" not in translated.message  # raw provider messages never reach users
