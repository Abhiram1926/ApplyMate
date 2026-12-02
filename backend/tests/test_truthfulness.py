"""ApplyMate's honesty rule, enforced in code: what isn't on the resume is treated as unknown.

The fake AI deliberately "lies" in these tests (claims skills, adds tools and numbers,
invents questions) and we check that our verification catches it.
"""

from app.services.ai.schemas import (
    InterviewQuestion,
    InterviewQuestionsAI,
    KeywordItem,
    ProjectRelevance,
    ResumeAnalysisAI,
    ResumeOptimizationAI,
    RewrittenBullet,
)
from app.services.ai.truthfulness import Evidence, new_numbers, new_technical_terms
from tests.test_resumes import make_pdf, upload

AI = "/api/v1/ai"
RESUME = "SKILLS React.js, JavaScript, Python, FastAPI, PostgreSQL, REST APIs\nBuilt a job tracker with React and FastAPI\nWrote unit tests with Pytest"
JD = "We are hiring a Frontend Developer. You will build UIs with React and TypeScript, deploy with Docker on AWS, and write tests. Experience with REST APIs is required."


def setup_resume(client, headers):
    assert upload(client, headers, make_pdf(RESUME)).status_code == 201


# ---------- matching rules ----------


def test_skill_matching_handles_real_world_spellings():
    resume = Evidence.of(RESUME)
    for present in ["React", "ReactJS", "React.js", "JS", "Postgres", "REST API integration", "Python FastAPI"]:
        assert resume.mentions(present), present
    for absent in ["TypeScript", "Docker", "AWS basics", "Kubernetes", "Node.js", "CI/CD fundamentals"]:
        assert not resume.mentions(absent), absent


def test_detects_invented_tools_and_numbers():
    resume, job = Evidence.of(RESUME), Evidence.of(JD)
    assert new_technical_terms("Built a job tracker with React, shipped with Docker on AWS", resume, job) == ["Docker", "AWS"]
    assert new_technical_terms("Built a job tracker with React and FastAPI", resume, job) == []
    assert new_numbers("Cut load time by 40% for [X] users", RESUME) == ["40%"]  # placeholders are allowed


# ---------- resume analysis ----------


def test_resume_analysis_claims_are_checked_against_the_resume(client, auth_headers, fake_ai):
    setup_resume(client, auth_headers)
    fake_ai.json_responses.append(
        ResumeAnalysisAI(
            summary="Good fit.",
            matching_skills=["React", "Docker"],  # Docker is NOT on the resume
            missing_skills=["PostgreSQL", "TypeScript"],  # PostgreSQL IS on the resume
            relevant_experience=[],
            keywords=[
                KeywordItem(keyword="React", importance="high", found_in_resume=True, evidence="React.js"),
                KeywordItem(keyword="Docker", importance="high", found_in_resume=True, evidence="containerised apps"),  # invented
                KeywordItem(keyword="REST APIs", importance="medium", found_in_resume=False, evidence=""),  # missed
                KeywordItem(keyword="TypeScript", importance="low", found_in_resume=False, evidence=""),
            ],
            project_relevance=[
                ProjectRelevance(project="job tracker", relevance="high", reason="Same stack"),
                ProjectRelevance(project="Kubernetes operator", relevance="high", reason="Invented"),
            ],
            improvement_suggestions=[
                "Start each bullet with a strong action verb",
                "Add Docker to your skills section",  # would invent a skill
                "Mention TypeScript experience in your projects",  # would invent experience
            ],
            recommended_topics=["Testing strategy"],
        )
    )
    body = client.post(f"{AI}/resume-analysis", headers=auth_headers, json={"job_description": JD}).json()
    result = body["result"]
    keywords = {item["keyword"]: item["found_in_resume"] for item in result["keywords"]}

    assert keywords == {"React": True, "Docker": False, "REST APIs": True, "TypeScript": False}
    assert "Docker" not in result["matching_skills"] and "PostgreSQL" in result["matching_skills"]
    assert set(result["missing_skills"]) >= {"Docker", "TypeScript"}
    assert result["improvement_suggestions"] == ["Start each bullet with a strong action verb"]
    assert [p["project"] for p in result["project_relevance"]] == ["job tracker"]
    assert {"Docker", "TypeScript"} <= set(result["recommended_topics"])  # unknown skills become things to learn

    # The score uses the CORRECTED keywords: React 3 + REST 2 of 3+3+2+1 = 5/9 -> 56.
    assert body["match_score"] == 56
    assert result["score_breakdown"]["label"] == "Keyword / skill coverage"
    check = result["truthfulness"]
    assert {c["item"] for c in check["corrections"]} >= {"Docker", "REST APIs", "PostgreSQL"}
    assert len(check["removed"]) == 3
    assert "isn't on your resume" in check["removed"][0]["reason"]


# ---------- optimize resume ----------


def test_optimize_resume_keeps_only_truthful_rewrites(client, auth_headers, fake_ai):
    setup_resume(client, auth_headers)
    fake_ai.json_responses.append(
        ResumeOptimizationAI(
            summary="Frontend developer building React apps with FastAPI back ends. Experienced with Docker and AWS deployments.",
            bullets=[
                RewrittenBullet(original="Built a job tracker with React and FastAPI", improved="Built a React job tracker backed by a FastAPI REST API", reason="Shows UI + API work"),
                RewrittenBullet(original="Wrote unit tests with Pytest", improved="Wrote unit tests with Pytest, raising coverage to 95%", reason="Quantified"),  # invented number
                RewrittenBullet(original="Built a job tracker with React and FastAPI", improved="Built and deployed a job tracker with React on AWS using Docker", reason="Matches JD"),  # invented tools
                RewrittenBullet(original="Led a team of 5 engineers", improved="Led a team of 5 frontend engineers", reason="Leadership"),  # not in resume at all
            ],
            skills_to_highlight=["React", "TypeScript", "REST APIs"],
            missing_skills=["TypeScript", "Docker", "React"],  # React is NOT missing
            tips=["Move Skills above Education", "Add a Docker section"],
        )
    )
    response = client.post(f"{AI}/optimize-resume", headers=auth_headers, json={"job_description": JD})
    assert response.status_code == 200, response.text
    body = response.json()
    result = body["result"]

    assert body["analysis_type"] == "resume_optimization" and body["match_score"] is None
    assert [b["improved"] for b in result["bullets"]] == ["Built a React job tracker backed by a FastAPI REST API"]
    assert result["summary"] == "Frontend developer building React apps with FastAPI back ends."
    assert result["skills_to_highlight"] == ["React", "REST APIs"]
    assert result["missing_skills"] == ["TypeScript", "Docker"]
    assert result["tips"] == ["Move Skills above Education"]
    reasons = " | ".join(item["reason"] for item in result["truthfulness"]["removed"])
    assert "95%" in reasons and "Docker" in reasons and "isn't in your resume" in reasons

    # The prompt carries the honesty rules; the result is listed with the other analyses.
    assert "does NOT have it" in fake_ai.calls[-1]["system"]
    listed = client.get(f"{AI}/analyses", headers=auth_headers, params={"type": "resume_optimization"}).json()
    assert listed["total"] == 1


# ---------- interview questions ----------


def question(text, level, topic, reference):
    return InterviewQuestion(question=text, level=level, topic=topic, jd_reference=reference, suggested_answer="a", key_points=["k"])


def test_job_description_questions_are_traceable_and_grouped_by_level(client, auth_headers, fake_ai):
    setup_resume(client, auth_headers)  # becomes the default resume: used only for our local check
    fake_ai.json_responses.append(
        InterviewQuestionsAI(
            questions=[
                question("How does React reconcile updates?", "advanced", "React", "build UIs with React and TypeScript"),
                question("What is a REST API?", "beginner", "REST APIs", "Experience with REST APIs is required"),
                question("Explain Kubernetes pods.", "intermediate", "Kubernetes", "manage Kubernetes clusters"),  # not in the JD
                question("How would you containerise this app?", "intermediate", "Docker", "deploy with Docker on AWS"),
            ]
        )
    )
    body = client.post(
        f"{AI}/interview-questions",
        headers=auth_headers,
        json={"role": "Frontend Developer", "category": "job_description", "count": 3, "job_description": JD},
    ).json()
    result = body["result"]

    assert [q["level"] for q in result["questions"]] == ["beginner", "intermediate", "advanced"]  # grouped in order
    assert "Explain Kubernetes pods." not in [q["question"] for q in result["questions"]]
    assert result["truthfulness"]["removed"][0]["item"] == "Explain Kubernetes pods."
    in_resume = {q["topic"]: q["in_resume"] for q in result["questions"]}
    assert in_resume == {"REST APIs": True, "Docker": False, "React": True}
    assert result["levels"] == {"beginner": 1, "intermediate": 1, "advanced": 1}
    assert result["based_on_job_description"] is True

    prompt = fake_ai.calls[-1]["prompt"]
    assert "beginner 1, intermediate 1, advanced 1" in prompt and "<job_description>" in prompt
    assert "Pytest" not in prompt  # the resume is NOT sent to the AI for interview questions


def test_job_description_category_needs_a_description(client, auth_headers, fake_ai):
    missing = client.post(f"{AI}/interview-questions", headers=auth_headers, json={"role": "Dev", "category": "job_description", "count": 3})
    assert missing.status_code == 422
    too_short = client.post(f"{AI}/interview-questions", headers=auth_headers, json={"role": "Dev", "category": "job_description", "count": 3, "job_description": "React dev"})
    assert too_short.status_code == 400 and fake_ai.calls == []


def test_general_categories_still_work_without_a_job_description(client, auth_headers, fake_ai):
    fake_ai.json_responses.append(InterviewQuestionsAI(questions=[question("What is a closure?", "beginner", "Closures", "")]))
    body = client.post(f"{AI}/interview-questions", headers=auth_headers, json={"role": "Dev", "category": "javascript", "count": 3}).json()
    assert body["result"]["questions"][0]["in_resume"] is None  # no resume uploaded: nothing to compare
    assert body["result"]["based_on_job_description"] is False
