"""A fake AI provider for tests: no network, no API key, no cost, fully predictable.

Fake embeddings: every word is hashed into one of 768 slots ("feature hashing"), then the
vector is normalised. Texts sharing words get similar vectors, so search ranking in tests
behaves like real semantic search for overlapping vocabulary, offline and deterministic.

Tests queue up the responses they want (or errors to raise) and then inspect `calls`
to verify what our code sent to the "model" (e.g. that emails were redacted).
"""

import hashlib
import math
import re
import time

from app.models.document_chunk import EMBEDDING_DIMENSIONS
from app.services.ai import monitoring
from app.services.ai.provider import AIResult, ChatTurn, ModelStep, TokenUsage, ToolCall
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


def sample_questions(count: int = 2, levels=("beginner", "intermediate", "advanced"), jd_reference: str = "", topic: str = "React") -> InterviewQuestionsAI:
    return InterviewQuestionsAI(
        questions=[
            InterviewQuestion(
                question=f"Question {n}?", level=levels[(n - 1) % len(levels)], topic=topic, jd_reference=jd_reference,
                suggested_answer="Answer", key_points=["point"],
            )
            for n in range(1, count + 1)
        ]
    )


def sample_feedback() -> AnswerFeedbackAI:
    return AnswerFeedbackAI(score=7, verdict="Solid answer.", strengths=["Clear"], improvements=["Add an example"], improved_answer="Better answer")


STOP_WORDS = {"a", "an", "and", "the", "of", "to", "in", "with", "for", "on", "at", "is", "are", "we", "you", "our", "section", "job", "resume", "title", "company"}


def fake_vector(text: str) -> list[float]:
    vector = [0.0] * EMBEDDING_DIMENSIONS
    for word in re.findall(r"[a-z0-9+#]+", text.lower()):
        if word not in STOP_WORDS:
            vector[int(hashlib.md5(word.encode()).hexdigest(), 16) % EMBEDDING_DIMENSIONS] += 1.0
    length = math.sqrt(sum(x * x for x in vector))
    if length == 0:
        vector[0], length = 1.0, 1.0
    return [x / length for x in vector]


class FakeAIProvider:
    model_name = "fake-model"
    embedding_model = "fake-embedding"

    def __init__(self):
        self.json_responses: list = []
        self.text_responses: list = []
        self.calls: list[dict] = []
        self.embed_calls: list[tuple[str, list[str]]] = []
        self.embed_error: Exception | None = None
        # Agent: each item is one model step: a ModelStep, an Exception, or a shortcut
        # (a string = final answer; a list of (tool_name, args) = tool calls).
        self.agent_steps: list = []
        self.agent_calls: list[dict] = []

    def _report(self, operation, item=None, usage=None, items=None, model=None):
        """Report to monitoring exactly like the real provider does (success or failure)."""
        failed = isinstance(item, Exception)
        monitoring.record(
            operation=operation, model=model or self.model_name, started=time.perf_counter(), success=not failed,
            error_code=type(item).__name__ if failed else None, usage=None if failed else usage, items=items,
        )

    def embed(self, texts, *, task_type):
        self.embed_calls.append((task_type, list(texts)))
        self._report("embed", self.embed_error, items=len(texts), model=self.embedding_model)
        if self.embed_error:
            raise self.embed_error
        return [fake_vector(text) for text in texts]

    def generate_json(self, *, system, prompt, schema, temperature=0.2):
        self.calls.append({"system": system, "prompt": prompt, "schema": schema})
        item = self.json_responses.pop(0)
        self._report("generate_json", item, TokenUsage(100, 50, 150))
        if isinstance(item, Exception):
            raise item
        return AIResult(data=item, model=self.model_name, usage=TokenUsage(100, 50, 150))

    def generate_text(self, *, system, turns: list[ChatTurn], temperature=0.5):
        self.calls.append({"system": system, "turns": turns})
        item = self.text_responses.pop(0) if self.text_responses else "Fake assistant reply."
        self._report("generate_text", item, TokenUsage(40, 20, 60))
        if isinstance(item, Exception):
            raise item
        return AIResult(data=item, model=self.model_name, usage=TokenUsage(40, 20, 60))

    def generate_with_tools(self, *, system, turns, tools, allow_calls=True, temperature=0.2):
        self.agent_calls.append({"system": system, "turns": list(turns), "tools": [t.name for t in tools], "allow_calls": allow_calls})
        item = self.agent_steps.pop(0) if self.agent_steps else "Fake agent reply."
        self._report("generate_with_tools", item, TokenUsage(30, 10, 40))
        if isinstance(item, Exception):
            raise item
        if isinstance(item, str):
            item = ModelStep(text=item, calls=[])
        elif isinstance(item, list):
            item = ModelStep(text=None, calls=[ToolCall(name=name, args=args, id=f"call-{n}") for n, (name, args) in enumerate(item)])
        return AIResult(data=item, model=self.model_name, usage=TokenUsage(30, 10, 40))


def call(name: str, **args) -> tuple[str, dict]:
    """Shortcut for tests: fake_ai.agent_steps.append([call("search_applications", query="react")])"""
    return name, args
