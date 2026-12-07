"""Writing drafts (POST /ai/writing-draft): cover letters and emails built only from the resume."""

from app.services.ai.schemas import WritingDraftAI
from app.services.ai.writing_service import verify_draft
from tests.test_truthfulness import JD, RESUME, setup_resume


def create_application(client, headers, description=JD):
    response = client.post(
        "/api/v1/applications",
        json={"company_name": "Acme Cloud", "job_title": "Frontend Developer", "job_description": description, "status": "interview"},
        headers=headers,
    )
    assert response.status_code == 201
    return response.json()["id"]


LETTER = (
    "Dear Priya,\n\n"
    "I'm excited to apply for the Frontend Developer role at Acme Cloud. I built a job tracker with React and FastAPI.\n\n"
    "I have 5 years of experience with TypeScript and Docker. I wrote unit tests with Pytest. "
    "I'm keen to learn TypeScript and Docker quickly.\n\n"
    "Best regards,\nAlex"
)


def test_cover_letter_keeps_resume_facts_and_removes_invented_claims(client, auth_headers, fake_ai):
    setup_resume(client, auth_headers)
    application_id = create_application(client, auth_headers)
    fake_ai.json_responses.append(WritingDraftAI(subject="ignored for letters", body=LETTER))

    response = client.post(
        "/api/v1/ai/writing-draft",
        json={"application_id": application_id, "kind": "cover_letter", "tone": "friendly", "recipient_name": "Priya"},
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    draft = response.json()

    assert draft["subject"] == ""  # cover letters have no subject
    assert "I built a job tracker with React and FastAPI." in draft["body"]
    assert "I'm keen to learn TypeScript and Docker quickly." in draft["body"]  # learning is honest
    assert "Acme Cloud" in draft["body"] and "Dear Priya," in draft["body"]  # names are not "invented skills"
    assert "5 years" not in draft["body"]
    assert [item["item"] for item in draft["removed"]] == ["I have 5 years of experience with TypeScript and Docker."]
    assert "isn't on your resume" in draft["removed"][0]["reason"]

    prompt = fake_ai.calls[0]["prompt"]
    assert "Acme Cloud" in prompt and "Frontend Developer" in prompt and "<resume>" in prompt and "Tone: friendly" in prompt


def test_thank_you_email_has_a_subject_and_numbers_from_notes_are_allowed(client, auth_headers, fake_ai):
    setup_resume(client, auth_headers)
    application_id = create_application(client, auth_headers)
    fake_ai.json_responses.append(WritingDraftAI(
        subject="Thank you for the interview",
        body="Hi Priya,\n\nThank you for the 2 rounds on Monday. I enjoyed discussing the REST APIs I built.\n\nBest,\nAlex",
    ))
    response = client.post(
        "/api/v1/ai/writing-draft",
        json={"application_id": application_id, "kind": "thank_you_email", "notes": "Had 2 rounds with Priya on Monday"},
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    draft = response.json()
    assert draft["subject"] == "Thank you for the interview"
    assert "Thank you for the 2 rounds on Monday." in draft["body"]
    assert draft["removed"] == []


def test_drafts_need_a_resume_and_your_own_application(client, auth_headers, other_auth_headers, fake_ai):
    application_id = create_application(client, auth_headers)
    no_resume = client.post("/api/v1/ai/writing-draft", json={"application_id": application_id, "kind": "follow_up_email"}, headers=auth_headers)
    assert no_resume.status_code in (400, 422)
    assert "resume" in no_resume.json()["error"]["message"].lower()

    setup_resume(client, other_auth_headers)
    someone_elses = client.post("/api/v1/ai/writing-draft", json={"application_id": application_id, "kind": "follow_up_email"}, headers=other_auth_headers)
    assert someone_elses.status_code == 404
    assert fake_ai.calls == []  # no AI call for invalid requests


def test_unknown_kind_is_rejected(client, auth_headers, fake_ai):
    application_id = create_application(client, auth_headers)
    response = client.post("/api/v1/ai/writing-draft", json={"application_id": application_id, "kind": "poem"}, headers=auth_headers)
    assert response.status_code == 422


def test_verify_draft_keeps_paragraphs_and_greeting_lines():
    body, removed = verify_draft(
        "Hello Sam,\n\nI built a job tracker with React. I scaled it to 10000 users.\n\nThanks,\nAlex",
        resume_text=RESUME, job_description=JD, allowed_text="Sam Alex",
    )
    assert body == "Hello Sam,\n\nI built a job tracker with React.\n\nThanks,\nAlex"
    assert removed[0]["item"] == "I scaled it to 10000 users."
