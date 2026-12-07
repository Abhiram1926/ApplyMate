"""Shapes the AI must return (structured output) and the scoring derived from them.

These Pydantic models are sent to Gemini as the response schema AND used to validate
the answer. Keep them simple: plain strings, lists and Literal choices work best.
"""

from typing import Literal

from pydantic import BaseModel, Field

Importance = Literal["high", "medium", "low"]


# ---------- Resume analysis ----------


class KeywordItem(BaseModel):
    keyword: str = Field(description="A skill, tool or qualification the job description asks for")
    importance: Importance = Field(description="How important it is in the job description")
    found_in_resume: bool = Field(description="True ONLY if the resume clearly shows it")
    evidence: str = Field(description="Short quote/paraphrase from the resume proving it, or empty string")


class ProjectRelevance(BaseModel):
    project: str
    relevance: Importance
    reason: str


class ResumeAnalysisAI(BaseModel):
    summary: str = Field(description="2-3 sentence neutral overview of the fit")
    matching_skills: list[str]
    missing_skills: list[str]
    relevant_experience: list[str] = Field(description="Experience from the resume relevant to this job")
    keywords: list[KeywordItem] = Field(description="8-20 key requirements from the job description")
    project_relevance: list[ProjectRelevance] = Field(description="Projects that appear in the resume only")
    improvement_suggestions: list[str] = Field(
        description="How to better PRESENT what the resume already contains (wording, structure, quantifying real results, ordering). "
        "Never suggest adding a skill, tool or experience that is not in the resume."
    )
    recommended_topics: list[str] = Field(description="Skills from the job description that are NOT in the resume: things to learn")


# ---------- Job match ----------


class RequirementMatch(BaseModel):
    requirement: str
    category: Literal["must_have", "nice_to_have"]
    status: Literal["met", "partial", "missing"]
    evidence: str = Field(description="What in the resume supports this, or empty string")


class JobMatchAI(BaseModel):
    summary: str
    requirements: list[RequirementMatch] = Field(description="5-15 requirements from the job description")
    suggested_projects: list[str] = Field(description="Project ideas that would demonstrate missing requirements")
    improvements: list[str]
    interview_topics: list[str] = Field(description="Topics likely to come up in interviews for this role")


# ---------- Interview preparation (Phase 9) ----------


Level = Literal["beginner", "intermediate", "advanced"]


class InterviewQuestion(BaseModel):
    question: str
    level: Level
    topic: str = Field(
        description="The main skill or technology tested, written as it would appear in a skills list: "
        "usually 1-2 words such as 'React', 'TypeScript', 'Jest', 'Docker', 'SQL'. Not a sub-concept like 'React props'."
    )
    jd_reference: str = Field(
        description="An EXACT short quote (3-15 words) copied from the job description that this question tests. "
        "Empty string when no job description was given."
    )
    question_type: Literal["technical", "scenario", "behavioral", "project"] = Field(
        default="technical",
        description="technical = knowledge of a skill; scenario = solve a realistic on-the-job problem; "
        "behavioral = teamwork/ownership situations; project = how the candidate would apply the skill in their own work",
    )
    suggested_answer: str = Field(description="A concise model answer a candidate could give")
    key_points: list[str] = Field(description="Points a strong answer should cover")


class InterviewQuestionsAI(BaseModel):
    questions: list[InterviewQuestion]


class AnswerFeedbackAI(BaseModel):
    score: int = Field(description="1 to 10")
    verdict: str = Field(description="One-sentence overall assessment")
    strengths: list[str]
    improvements: list[str]
    improved_answer: str


# ---------- Resume optimization ----------


class RewrittenBullet(BaseModel):
    original: str = Field(description="The bullet or sentence copied EXACTLY from the resume")
    improved: str = Field(description="The same fact, better worded for this job. No new skills, tools, employers or numbers.")
    reason: str = Field(description="Why this version fits the job description better")


class WritingDraftAI(BaseModel):
    subject: str = Field(description="Email subject line; empty string for a cover letter")
    body: str = Field(description="The full text, with paragraphs separated by blank lines")


class ResumeOptimizationAI(BaseModel):
    summary: str = Field(description="A 2-3 sentence professional summary built ONLY from facts in the resume, aimed at this job")
    bullets: list[RewrittenBullet] = Field(description="5-12 existing resume bullets rewritten for this job")
    skills_to_highlight: list[str] = Field(description="Skills that are IN the resume AND relevant to the job, most relevant first")
    missing_skills: list[str] = Field(description="Skills the job asks for that are NOT in the resume. These must not appear anywhere else.")
    tips: list[str] = Field(description="Structure/formatting tips (section order, length, keywords to keep). No new content.")


# ---------- Scoring: computed by OUR code, not by the AI ----------

IMPORTANCE_WEIGHTS = {"high": 3, "medium": 2, "low": 1}
REQUIREMENT_WEIGHTS = {"must_have": 2, "nice_to_have": 1}
STATUS_CREDIT = {"met": 1.0, "partial": 0.5, "missing": 0.0}


def keyword_score(keywords: list[KeywordItem]) -> dict:
    """Weighted share of job keywords found in the resume.

    score = 100 × (sum of weights of FOUND keywords) / (sum of weights of ALL keywords)
    with weights high=3, medium=2, low=1.
    """
    total = sum(IMPORTANCE_WEIGHTS[item.importance] for item in keywords)
    matched = sum(IMPORTANCE_WEIGHTS[item.importance] for item in keywords if item.found_in_resume)
    by_importance = {
        level: {
            "found": sum(1 for item in keywords if item.importance == level and item.found_in_resume),
            "total": sum(1 for item in keywords if item.importance == level),
        }
        for level in IMPORTANCE_WEIGHTS
    }
    return {
        "score": round(100 * matched / total) if total else None,
        "matched_weight": matched,
        "total_weight": total,
        "by_importance": by_importance,
        "label": "Keyword / skill coverage",
        "method": (
            "Keyword / skill coverage: the weighted share of the job description's keywords and skills that your resume shows "
            "(high importance = 3 points, medium = 2, low = 1). Every 'found' is checked against your resume text by our code. "
            "It is not an ATS score."
        ),
    }


def requirement_score(requirements: list[RequirementMatch]) -> dict:
    """must-have requirements count double; 'partial' earns half credit."""
    total = sum(REQUIREMENT_WEIGHTS[req.category] for req in requirements)
    earned = sum(REQUIREMENT_WEIGHTS[req.category] * STATUS_CREDIT[req.status] for req in requirements)
    counts = {status: sum(1 for req in requirements if req.status == status) for status in STATUS_CREDIT}
    return {
        "score": round(100 * earned / total) if total else None,
        "earned_weight": earned,
        "total_weight": total,
        "counts": counts,
        "label": "Requirement coverage",
        "method": "Requirement coverage: must-have requirements count double; met = full credit, partial = half, missing = none.",
    }


DISCLAIMER = (
    "This is an estimated heuristic match score generated with AI assistance. It is not an ATS score, "
    "not a hiring decision and not a guarantee of selection. Always review the suggestions yourself."
)
