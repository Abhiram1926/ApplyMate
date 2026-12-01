"""Interview preparation + career assistant chat tests (fake AI provider)."""

from app.services.ai.errors import AIUnavailableError
from tests.fake_ai import sample_feedback, sample_questions

AI = "/api/v1/ai"


# ---------- interview questions ----------


def test_generate_questions_is_stored_and_trimmed(client, auth_headers, fake_ai):
    fake_ai.json_responses.append(sample_questions(count=4))  # model returns more than asked
    response = client.post(f"{AI}/interview-questions", headers=auth_headers, json={"role": "Frontend Developer", "experience_level": "junior", "category": "react", "count": 3})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["analysis_type"] == "interview_questions"
    assert len(body["result"]["questions"]) == 3
    assert body["title"].startswith("React · Frontend Developer")
    assert "Junior" in fake_ai.calls[0]["prompt"] and "React" in fake_ai.calls[0]["prompt"]


def test_questions_can_use_application_context(client, auth_headers, other_auth_headers, fake_ai):
    app = client.post("/api/v1/applications", headers=auth_headers, json={"company_name": "Acme", "job_title": "Dev", "job_description": "Must know GraphQL. Email jobs@acme.example"}).json()
    fake_ai.json_responses.append(sample_questions())
    client.post(f"{AI}/interview-questions", headers=auth_headers, json={"role": "Dev", "category": "full_stack", "application_id": app["id"]})
    prompt = fake_ai.calls[0]["prompt"]
    assert "GraphQL" in prompt and "jobs@acme.example" not in prompt  # context used, email redacted

    # Bob can't use Alice's application as context.
    response = client.post(f"{AI}/interview-questions", headers=other_auth_headers, json={"role": "Dev", "category": "sql", "application_id": app["id"]})
    assert response.status_code == 404


def test_question_request_validation(client, auth_headers, fake_ai):
    bad = client.post(f"{AI}/interview-questions", headers=auth_headers, json={"role": "Dev", "category": "cooking", "count": 50})
    assert bad.status_code == 422
    assert fake_ai.calls == []


def test_evaluate_answer_clamps_score(client, auth_headers, fake_ai):
    feedback = sample_feedback()
    feedback.score = 42  # model ignored the 1-10 range
    fake_ai.json_responses.append(feedback)
    response = client.post(
        f"{AI}/evaluate-answer",
        headers=auth_headers,
        json={"question": "What is a closure?", "answer": "A function that remembers variables from its outer scope.", "role": "Frontend Developer", "category": "javascript"},
    )
    assert response.status_code == 200
    result = response.json()["result"]
    assert result["score"] == 10
    assert result["question"] == "What is a closure?"
    assert "<answer>" in fake_ai.calls[0]["prompt"]


# ---------- career assistant chat ----------


def test_chat_creates_session_and_keeps_history(client, auth_headers, fake_ai):
    fake_ai.text_responses += ["First reply", "Second reply"]
    first = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "How do I prepare for a React interview?"})
    assert first.status_code == 200, first.text
    session_id = first.json()["session"]["id"]
    assert first.json()["session"]["title"] == "How do I prepare for a React interview?"
    assert first.json()["assistant_message"]["content"] == "First reply"

    second = client.post(f"{AI}/chat", headers=auth_headers, json={"session_id": session_id, "message": "And for HR rounds?"})
    assert second.json()["session"]["id"] == session_id

    turns = fake_ai.calls[1]["turns"]  # the 2nd call sends the whole conversation
    assert [t.role for t in turns] == ["user", "model", "user"]
    assert turns[-1].text == "And for HR rounds?"

    session = client.get(f"{AI}/chat/sessions/{session_id}", headers=auth_headers).json()
    assert [m["content"] for m in session["messages"]] == [
        "How do I prepare for a React interview?", "First reply", "And for HR rounds?", "Second reply",
    ]


def test_chat_includes_only_own_job_context(client, auth_headers, other_auth_headers, fake_ai):
    client.post("/api/v1/applications", headers=auth_headers, json={"company_name": "Acme", "job_title": "React Dev", "status": "interview", "notes": "secret note"})
    client.post("/api/v1/applications", headers=other_auth_headers, json={"company_name": "BobCorp", "job_title": "Bob Job"})

    client.post(f"{AI}/chat", headers=auth_headers, json={"message": "Summarize my search"})
    system = fake_ai.calls[0]["system"]
    assert "React Dev at Acme (interview)" in system
    assert "BobCorp" not in system and "secret note" not in system

    client.post(f"{AI}/chat", headers=auth_headers, json={"message": "No context please", "include_job_search_context": False})
    assert "React Dev at Acme" not in fake_ai.calls[1]["system"]  # no job data when the user opts out


def test_failed_ai_reply_does_not_leave_half_conversation(client, auth_headers, fake_ai):
    fake_ai.text_responses.append(AIUnavailableError())
    response = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "Hello?"})
    assert response.status_code == 503
    assert client.get(f"{AI}/chat/sessions", headers=auth_headers).json() == []


def test_chat_sessions_are_private_and_manageable(client, auth_headers, other_auth_headers, fake_ai):
    session_id = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "Hi"}).json()["session"]["id"]
    url = f"{AI}/chat/sessions/{session_id}"

    assert client.get(f"{AI}/chat/sessions", headers=other_auth_headers).json() == []
    assert client.get(url, headers=other_auth_headers).status_code == 404
    # Bob can't post into Alice's conversation.
    assert client.post(f"{AI}/chat", headers=other_auth_headers, json={"session_id": session_id, "message": "x"}).status_code == 404

    assert client.put(url, headers=auth_headers, json={"title": "Renamed"}).json()["title"] == "Renamed"
    assert client.delete(url, headers=auth_headers).status_code == 204
    assert client.get(url, headers=auth_headers).status_code == 404
