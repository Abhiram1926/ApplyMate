"""A fake AI provider for tests: no network, no API key, no cost, fully predictable.

Tests queue up the responses they want (or errors to raise) and then inspect `calls`
to verify what our code sent to the "model" (e.g. that emails were redacted).
"""

from app.services.ai.provider import AIResult, ChatTurn, TokenUsage
from app.services.ai.schemas import (
    AnswerFeedbackAI,
    InterviewQuestion,
    InterviewQuestionsAI,
    JobMatchAI,
    KeywordItem,
    ProjectRelevance,
    RequirementMatch,
    ResumeAnalysisAI,
)


def sample_resume_analysis() -> ResumeAnalysisAI:
    return ResumeAnalysisAI(
        summary="Good frontend fit; backend depth is limited.",
        matching_skills=["React", "JavaScript"],
        missing_skills=["TypeScript", "Docker"],
        relevant_experience=["Web development internship building React components"],
        keywords=[
            KeywordItem(keyword="React", importance="high", found_in_resume=True, evidence="React components"),
            KeywordItem(keyword="TypeScript", importance="high", found_in_resume=False, evidence=""),
            KeywordItem(keyword="REST APIs", importance="medium", found_in_resume=True, evidence="REST APIs"),
            KeywordItem(keyword="Docker", importance="low", found_in_resume=False, evidence=""),
        ],
        project_relevance=[ProjectRelevance(project="ApplyMate", relevance="high", reason="Full stack React + API")],
        improvement_suggestions=["Quantify the impact of your internship work"],
        recommended_topics=["TypeScript basics", "Docker fundamentals"],
    )


def sample_job_match() -> JobMatchAI:
    return JobMatchAI(
        summary="Meets most must-haves.",
        requirements=[
            RequirementMatch(requirement="React", category="must_have", status="met", evidence="React projects"),
            RequirementMatch(requirement="Testing", category="must_have", status="partial", evidence="Some Jest"),
            RequirementMatch(requirement="Docker", category="nice_to_have", status="missing", evidence=""),
        ],
        suggested_projects=["Containerize ApplyMate with Docker"],
        improvements=["Add a testing section"],
        interview_topics=["React hooks", "Testing strategy"],
    )


def sample_questions(count: int = 2) -> InterviewQuestionsAI:
    return InterviewQuestionsAI(
        questions=[
            InterviewQuestion(question=f"Question {n}?", difficulty="easy", suggested_answer="Answer", key_points=["point"])
            for n in range(1, count + 1)
        ]
    )


def sample_feedback() -> AnswerFeedbackAI:
    return AnswerFeedbackAI(score=7, verdict="Solid answer.", strengths=["Clear"], improvements=["Add an example"], improved_answer="Better answer")


class FakeAIProvider:
    model_name = "fake-model"

    def __init__(self):
        self.json_responses: list = []
        self.text_responses: list = []
        self.calls: list[dict] = []

    def generate_json(self, *, system, prompt, schema, temperature=0.2):
        self.calls.append({"system": system, "prompt": prompt, "schema": schema})
        item = self.json_responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return AIResult(data=item, model=self.model_name, usage=TokenUsage(100, 50, 150))

    def generate_text(self, *, system, turns: list[ChatTurn], temperature=0.5):
        self.calls.append({"system": system, "turns": turns})
        item = self.text_responses.pop(0) if self.text_responses else "Fake assistant reply."
        if isinstance(item, Exception):
            raise item
        return AIResult(data=item, model=self.model_name, usage=TokenUsage(40, 20, 60))
