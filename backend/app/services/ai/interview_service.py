"""Interview preparation: generate questions, evaluate the user's answers."""

import hashlib
import secrets

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import AIAnalysis, JobApplication, User
from app.models.enums import AnalysisType
from app.schemas.ai import EvaluateAnswerRequest, InterviewQuestionsRequest
from app.services.ai.privacy import prepare_text
from app.services.ai.prompts import ANSWER_FEEDBACK_SYSTEM, INTERVIEW_QUESTIONS_SYSTEM
from app.services.ai.provider import AIProvider, AIResult
from app.services.ai.schemas import AnswerFeedbackAI, InterviewQuestionsAI
from app.services.ownership import get_owned

CATEGORY_LABELS = {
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


def generate_questions(db: Session, user: User, provider: AIProvider, request: InterviewQuestionsRequest) -> AIAnalysis:
    max_chars = get_settings().AI_MAX_INPUT_CHARS // 3
    application = get_owned(db, JobApplication, request.application_id, user, "Application") if request.application_id else None

    context_parts = []
    if application and application.job_description:
        context_parts.append(f"Job description for {application.job_title}:\n{prepare_text(application.job_description, max_chars)}")
    if request.project_description:
        context_parts.append(f"Candidate's project:\n{prepare_text(request.project_description, max_chars)}")
    context = "\n\n".join(context_parts)

    category = CATEGORY_LABELS[request.category]
    prompt = (
        f"Role: {request.role}\nExperience level: {LEVEL_LABELS[request.experience_level]}\n"
        f"Category: {category}\nNumber of questions: {request.count}\n"
        + (f"<context>\n{context}\n</context>" if context else "")
    )
    result = provider.generate_json(system=INTERVIEW_QUESTIONS_SYSTEM, prompt=prompt, schema=InterviewQuestionsAI, temperature=0.7)

    questions = result.data.questions[: request.count]
    payload = {
        "questions": [question.model_dump() for question in questions],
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
