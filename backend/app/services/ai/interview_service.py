"""Interview preparation: generate questions, evaluate the user's answers."""

import hashlib
import secrets

from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from app.core.config import get_settings
from app.models import AIAnalysis, JobApplication, Resume, User
from app.models.enums import AnalysisType
from app.schemas.ai import EvaluateAnswerRequest, InterviewQuestionsRequest
from app.services.ai import truthfulness
from app.services.ai.errors import AIInputError
from app.services.ai.privacy import prepare_text
from app.services.ai.prompts import ANSWER_FEEDBACK_SYSTEM, INTERVIEW_QUESTIONS_SYSTEM
from app.services.ai.provider import AIProvider, AIResult
from app.services.ai.schemas import AnswerFeedbackAI, InterviewQuestionsAI
from app.services.ownership import get_owned

CATEGORY_LABELS = {
    "job_description": "Based on the job description (its required skills and responsibilities)",
    "javascript": "JavaScript",
    "react": "React",
    "python": "Python",
    "fastapi": "FastAPI",
    "sql": "SQL",
    "full_stack": "Full Stack Development",
    "hr": "HR / behavioural",
    "project_based": "Project-based (discussing the candidate's own project)",
}

LEVEL_LABELS = {"intern": "Intern", "junior": "Junior (0-2 years)", "mid": "Mid-level (2-5 years)", "senior": "Senior (5+ years)"}


def _store(db: Session, user: User, kind: AnalysisType, title: str, result: AIResult, payload: dict, application_id=None) -> AIAnalysis:
    analysis = AIAnalysis(
        user_id=user.id,
        analysis_type=kind,
        application_id=application_id,
        title=title[:200],
        # Questions/feedback are intentionally NOT cached: asking again should give fresh practice.
        input_hash=hashlib.sha256(secrets.token_bytes(16)).hexdigest(),
        result=payload,
        model_name=result.model,
        prompt_tokens=result.usage.prompt_tokens,
        output_tokens=result.usage.output_tokens,
        total_tokens=result.usage.total_tokens,
    )
    db.add(analysis)
    db.commit()
    db.refresh(analysis)
    return analysis


LEVELS = ("beginner", "intermediate", "advanced")
MIN_JOB_DESCRIPTION_CHARS = 50


def level_counts(total: int) -> dict[str, int]:
    """6 -> 2/2/2, 8 -> 3/3/2: an even split, extras going to the easier levels first."""
    base, extra = divmod(total, 3)
    return {level: base + (1 if index < extra else 0) for index, level in enumerate(LEVELS)}


def _default_resume_text(db: Session, user: User) -> str | None:
    """Used ONLY on our server to mark topics the resume doesn't show; it is not sent to the AI."""
    resume = db.scalar(select(Resume).options(undefer(Resume.extracted_text)).where(Resume.user_id == user.id, Resume.is_default.is_(True)))
    return resume.extracted_text if resume and (resume.extracted_text or "").strip() else None


def generate_questions(db: Session, user: User, provider: AIProvider, request: InterviewQuestionsRequest) -> AIAnalysis:
    max_chars = get_settings().AI_MAX_INPUT_CHARS // 3
    application = get_owned(db, JobApplication, request.application_id, user, "Application") if request.application_id else None
    job_description = (request.job_description or (application.job_description if application else None) or "").strip()
    if request.category == "job_description" and len(job_description) < MIN_JOB_DESCRIPTION_CHARS:
        raise AIInputError(f"The job description is too short. Paste at least {MIN_JOB_DESCRIPTION_CHARS} characters, or pick an application that has one.")

    context_parts = []
    if job_description:
        heading = f"Job description for {application.job_title}" if application else "Job description"
        context_parts.append(f"{heading}:\n<job_description>\n{prepare_text(job_description, max_chars)}\n</job_description>")
    if request.project_description:
        context_parts.append(f"Candidate's project:\n{prepare_text(request.project_description, max_chars)}")
    context = "\n\n".join(context_parts)

    counts = level_counts(request.count)
    category = CATEGORY_LABELS[request.category]
    prompt = (
        f"Role: {request.role}\nExperience level: {LEVEL_LABELS[request.experience_level]}\nCategory: {category}\n"
        f"Questions per level: beginner {counts['beginner']}, intermediate {counts['intermediate']}, advanced {counts['advanced']}\n"
        + (f"<context>\n{context}\n</context>" if context else "")
    )
    result = provider.generate_json(system=INTERVIEW_QUESTIONS_SYSTEM, prompt=prompt, schema=InterviewQuestionsAI, temperature=0.7)

    # Our checks: questions must quote the job description; topics missing from the resume are flagged.
    questions, check = truthfulness.verify_questions(result.data.questions, job_description or None, _default_resume_text(db, user))
    by_level = {level: [q for q in questions if q["level"] == level][: counts[level]] for level in LEVELS}
    payload = {
        "questions": [question for level in LEVELS for question in by_level[level]],
        "levels": {level: len(by_level[level]) for level in LEVELS},
        "based_on_job_description": bool(job_description),
        "truthfulness": check,
        "role": request.role,
        "experience_level": request.experience_level,
        "category": request.category,
    }
    title = f"{category.split(' (')[0]} · {request.role} ({request.experience_level})"
    return _store(db, user, AnalysisType.INTERVIEW_QUESTIONS, title, result, payload, application.id if application else None)


def evaluate_answer(db: Session, user: User, provider: AIProvider, request: EvaluateAnswerRequest) -> AIAnalysis:
    prompt = (
        f"Role: {request.role}\nExperience level: {LEVEL_LABELS[request.experience_level]}\n"
        f"Category: {CATEGORY_LABELS[request.category]}\n\nQuestion: {request.question}\n\n"
        f"<answer>\n{prepare_text(request.answer, 6000)}\n</answer>"
    )
    result = provider.generate_json(system=ANSWER_FEEDBACK_SYSTEM, prompt=prompt, schema=AnswerFeedbackAI, temperature=0.3)
    feedback = result.data
    feedback.score = max(1, min(10, feedback.score))  # never trust the model to respect the range
    payload = feedback.model_dump() | {"question": request.question, "answer": request.answer, "category": request.category}
    return _store(db, user, AnalysisType.ANSWER_FEEDBACK, f"Feedback: {request.question[:150]}", result, payload)
