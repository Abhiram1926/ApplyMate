"""Interview prep built from a resume analysis: 3 levels, traceable to the JD, progress saved."""

from app.services.ai.schemas import InterviewQuestion, InterviewQuestionsAI
from tests.fake_ai import sample_resume_analysis
from tests.test_truthfulness import JD, setup_resume

AI = "/api/v1/ai"
REFERENCES = {"React": "build UIs with React and TypeScript", "REST APIs": "Experience with REST APIs is required", "Docker": "deploy with Docker on AWS"}


def batch(level: str, count: int, extra: list[InterviewQuestion] = ()) -> InterviewQuestionsAI:
    topics = list(REFERENCES)
    questions = [
        InterviewQuestion(
            question=f"{level} question {n} about {topics[n % 3]}?", level=level, topic=topics[n % 3],
            jd_reference=REFERENCES[topics[n % 3]], question_type="technical", suggested_answer="Answer", key_points=["k"],
        )
        for n in range(count)
    ]
    return InterviewQuestionsAI(questions=questions + list(extra))


def analyse(client, headers, fake_ai) -> str:
    setup_resume(client, headers)
    fake_ai.json_responses.append(sample_resume_analysis())
    response = client.post(f"{AI}/resume-analysis", headers=headers, json={"job_description": JD})
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_prep_from_analysis_has_three_levels_traceable_to_the_jd(client, auth_headers, fake_ai):
    analysis_id = analyse(client, auth_headers, fake_ai)
    off_topic = InterviewQuestion(question="Explain Kubernetes pods?", level="advanced", topic="Kubernetes", jd_reference="manage Kubernetes clusters", suggested_answer="a", key_points=[])
    duplicate = InterviewQuestion(question="Beginner question 0 about React?", level="beginner", topic="React", jd_reference=REFERENCES["React"], suggested_answer="a", key_points=[])
    fake_ai.json_responses += [batch("beginner", 8, [duplicate]), batch("intermediate", 8), batch("advanced", 7, [off_topic])]

    response = client.post(f"{AI}/interview-prep", headers=auth_headers, json={"analysis_id": analysis_id, "per_level": 6})
    assert response.status_code == 200, response.text
    body = response.json()
    result = body["result"]

    assert body["analysis_type"] == "interview_questions" and body["cached"] is False
    assert body["title"].startswith("Interview prep · ")
    assert result["kind"] == "interview_prep" and result["source_analysis_id"] == analysis_id
    assert result["levels"] == {"beginner": 6, "intermediate": 6, "advanced": 6}
    assert [q["id"] for q in result["questions"]][:2] == ["b1", "b2"] and result["questions"][-1]["id"] == "a6"
    assert [q["level"] for q in result["questions"]] == ["beginner"] * 6 + ["intermediate"] * 6 + ["advanced"] * 6
    assert len({q["question"].lower() for q in result["questions"]}) == 18  # no duplicates
    assert "Explain Kubernetes pods?" not in [q["question"] for q in result["questions"]]
    assert result["truthfulness"]["removed"][0]["item"] == "Explain Kubernetes pods?"
    assert result["gap_topics"] == ["Docker"]  # Docker isn't on the resume
    assert result["strengths"] == ["React", "JavaScript"] and result["gaps"] == ["TypeScript", "Docker"]

    # Three parallel calls, one per level; the resume itself is never sent, only skill lists.
    prompts = [call["prompt"] for call in fake_ai.calls[-3:]]
    assert {p.split("ALL with level '")[1].split("'")[0] for p in prompts} == {"beginner", "intermediate", "advanced"}
    assert all("Pytest" not in p and "<job_description>" in p and "Docker" in p for p in prompts)

    # Asking again reuses the stored set: no new AI calls.
    calls = len(fake_ai.calls)
    again = client.post(f"{AI}/interview-prep", headers=auth_headers, json={"analysis_id": analysis_id, "per_level": 6}).json()
    assert again["id"] == body["id"] and again["cached"] is True and len(fake_ai.calls) == calls


def test_default_size_is_over_fifty_questions(client, auth_headers, fake_ai):
    analysis_id = analyse(client, auth_headers, fake_ai)
    fake_ai.json_responses += [batch(level, 20) for level in ("beginner", "intermediate", "advanced")]
    result = client.post(f"{AI}/interview-prep", headers=auth_headers, json={"analysis_id": analysis_id}).json()["result"]
    assert len(result["questions"]) == 51 and result["requested_per_level"] == 17


def test_progress_is_saved_and_only_known_ids_are_kept(client, auth_headers, fake_ai):
    analysis_id = analyse(client, auth_headers, fake_ai)
    fake_ai.json_responses += [batch(level, 6) for level in ("beginner", "intermediate", "advanced")]
    prep_id = client.post(f"{AI}/interview-prep", headers=auth_headers, json={"analysis_id": analysis_id, "per_level": 5}).json()["id"]

    saved = client.put(f"{AI}/interview-prep/{prep_id}/progress", headers=auth_headers, json={"practiced": ["b1", "a2", "zz9"], "bookmarked": ["i3"]})
    assert saved.status_code == 200
    assert saved.json() == {"practiced": ["a2", "b1"], "bookmarked": ["i3"]}
    stored = client.get(f"{AI}/analyses/{prep_id}", headers=auth_headers).json()["result"]["progress"]
    assert stored == {"practiced": ["a2", "b1"], "bookmarked": ["i3"]}


def test_prep_needs_an_analysis_of_the_right_kind_owned_by_the_user(client, auth_headers, fake_ai):
    analysis_id = analyse(client, auth_headers, fake_ai)
    fake_ai.json_responses += [batch(level, 6) for level in ("beginner", "intermediate", "advanced")]
    prep_id = client.post(f"{AI}/interview-prep", headers=auth_headers, json={"analysis_id": analysis_id, "per_level": 5}).json()["id"]

    # A prep set can't be the source of another prep set.
    assert client.post(f"{AI}/interview-prep", headers=auth_headers, json={"analysis_id": prep_id}).status_code == 400
    # Unknown / someone else's analysis.
    assert client.post(f"{AI}/interview-prep", headers=auth_headers, json={"analysis_id": "00000000-0000-0000-0000-000000000000"}).status_code == 404
    # Size limits.
    assert client.post(f"{AI}/interview-prep", headers=auth_headers, json={"analysis_id": analysis_id, "per_level": 40}).status_code == 422
