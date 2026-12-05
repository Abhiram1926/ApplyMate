"""Interview preparation: generate questions, evaluate the user's answers."""

import contextvars
import hashlib
import re
import secrets
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import select
from sqlalchemy.orm import Session, undefer

from app.core.config import get_settings
from app.models import AIAnalysis, JobApplication, Resume, User
from app.models.enums import AnalysisType
from app.schemas.ai import EvaluateAnswerRequest, InterviewPrepProgress, InterviewPrepRequest, InterviewQuestionsRequest
from app.services.ai import truthfulness
from app.services.ai.titles import job_title_from_description
from app.services.ai.errors import AIInputError
from app.services.ai.privacy import prepare_text
from app.services.ai.prompts import ANSWER_FEEDBACK_SYSTEM, INTERVIEW_PREP_SYSTEM, INTERVIEW_QUESTIONS_SYSTEM
from app.services.ai.provider import AIProvider, AIResult, TokenUsage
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


# ---------- interview prep built from a resume analysis ----------
#
# Flow: the candidate analyses their resume against a JD -> clicks "Prepare for this interview"
# -> we reuse THAT analysis (its JD, its resume, the skills it found and the gaps it found)
# to write 50+ questions in three levels. No role form: everything comes from the analysis.

PREP_SOURCE_TYPES = (AnalysisType.RESUME_ANALYSIS, AnalysisType.JOB_MATCH, AnalysisType.RESUME_OPTIMIZATION)
PREP_EXTRA_PER_LEVEL = 3  # ask for a few more than needed: some may fail our checks or be duplicates
LEVEL_PREFIX = {"beginner": "b", "intermediate": "i", "advanced": "a"}


def _strengths_and_gaps(analysis: AIAnalysis) -> tuple[list[str], list[str]]:
    """What the analysis found on the resume (strengths) and what the job wants that it lacks (gaps)."""
    result = analysis.result or {}
    if analysis.analysis_type == AnalysisType.JOB_MATCH:
        requirements = result.get("requirements") or []
        strengths = [r["requirement"] for r in requirements if r.get("status") in ("met", "partial")]
        gaps = [r["requirement"] for r in requirements if r.get("status") == "missing"]
    elif analysis.analysis_type == AnalysisType.RESUME_OPTIMIZATION:
        strengths, gaps = result.get("skills_to_highlight") or [], result.get("missing_skills") or []
    else:
        strengths, gaps = result.get("matching_skills") or [], result.get("missing_skills") or []
    return [str(s) for s in strengths][:30], [str(g) for g in gaps][:30]


def _resume_text_for(db: Session, user: User, analysis: AIAnalysis) -> str | None:
    """The analysed resume (or the default one if it was deleted). Used only for our local checks."""
    if analysis.resume_id:
        resume = db.scalar(select(Resume).options(undefer(Resume.extracted_text)).where(Resume.id == analysis.resume_id, Resume.user_id == user.id))
        if resume and (resume.extracted_text or "").strip():
            return resume.extracted_text
    return _default_resume_text(db, user)


def _prep_role(db: Session, analysis: AIAnalysis) -> str:
    application = db.get(JobApplication, analysis.application_id) if analysis.application_id else None
    return application.job_title if application else job_title_from_description(analysis.job_description or analysis.title)


def _dedupe_key(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def _sum_usage(results: list[AIResult]) -> TokenUsage:
    def total(field: str) -> int | None:
        values = [getattr(r.usage, field) for r in results if getattr(r.usage, field) is not None]
        return sum(values) if values else None

    return TokenUsage(total("prompt_tokens"), total("output_tokens"), total("total_tokens"))


def generate_prep(db: Session, user: User, provider: AIProvider, request: InterviewPrepRequest) -> tuple[AIAnalysis, bool]:
    """Returns (prep set, cached). One prep set per analysis + size is reused unless force=True."""
    source = get_owned(db, AIAnalysis, request.analysis_id, user, "Analysis")
    if source.analysis_type not in PREP_SOURCE_TYPES or not (source.job_description or "").strip():
        raise AIInputError("Interview prep is built from a resume analysis, job match or optimized resume. Run one of those first.")

    input_hash = hashlib.sha256(f"interview_prep|{source.id}|{request.per_level}|{request.experience_level}|{provider.model_name}".encode()).hexdigest()
    if not request.force:
        existing = db.scalar(
            select(AIAnalysis)
            .where(AIAnalysis.user_id == user.id, AIAnalysis.analysis_type == AnalysisType.INTERVIEW_QUESTIONS, AIAnalysis.input_hash == input_hash)
            .order_by(AIAnalysis.created_at.desc())
            .limit(1)
        )
        if existing:
            return existing, True

    job_description = source.job_description.strip()
    strengths, gaps = _strengths_and_gaps(source)
    role = _prep_role(db, source)
    max_chars = get_settings().AI_MAX_INPUT_CHARS // 2
    # Privacy: the resume itself is NOT sent. The AI only gets the skill lists the analysis produced.
    context = (
        f"<job_description>\n{prepare_text(job_description, max_chars)}\n</job_description>\n"
        f"Candidate strengths (on the resume): {', '.join(strengths) or 'none identified'}\n"
        f"Candidate gaps (asked for by the job, NOT on the resume): {', '.join(gaps) or 'none identified'}"
    )
    ask = request.per_level + PREP_EXTRA_PER_LEVEL

    def batch(level: str) -> AIResult:
        prompt = (
            f"Role: {role}\nExperience level: {LEVEL_LABELS[request.experience_level]}\n"
            f"Write exactly {ask} questions, ALL with level '{level}'.\n<context>\n{context}\n</context>"
        )
        return provider.generate_json(system=INTERVIEW_PREP_SYSTEM, prompt=prompt, schema=InterviewQuestionsAI, temperature=0.7)

    # Three levels = three independent AI calls, run at the same time (~3x faster than one after another).
    # copy_context(): each thread sees this request's monitoring bucket, so all three calls are recorded.
    with ThreadPoolExecutor(max_workers=len(LEVELS)) as pool:
        futures = [pool.submit(contextvars.copy_context().run, batch, level) for level in LEVELS]
        results = [future.result() for future in futures]

    seen: set[str] = set()
    unique = []
    for question in (q for result in results for q in result.data.questions):
        key = _dedupe_key(question.question)
        if key and key not in seen:
            seen.add(key)
            unique.append(question)

    questions, check = truthfulness.verify_questions(unique, job_description, _resume_text_for(db, user, source))
    ordered = []
    for level in LEVELS:
        for number, item in enumerate([q for q in questions if q["level"] == level][: request.per_level], start=1):
            ordered.append({"id": f"{LEVEL_PREFIX[level]}{number}", **item})

    levels = {level: sum(1 for q in ordered if q["level"] == level) for level in LEVELS}
    gap_topics = sorted({q["topic"] for q in ordered if q.get("in_resume") is False})
    payload = {
        "kind": "interview_prep",
        "source_analysis_id": str(source.id),
        "source_analysis_type": source.analysis_type.value,
        "source_title": source.title,
        "role": role,
        "experience_level": request.experience_level,
        "category": "job_description",
        "based_on_job_description": True,
        "requested_per_level": request.per_level,
        "levels": levels,
        "strengths": strengths,
        "gaps": gaps,
        "gap_topics": gap_topics,
        "questions": ordered,
        "truthfulness": check,
        "progress": {"practiced": [], "bookmarked": []},
    }
    usage = _sum_usage(results)
    prep = AIAnalysis(
        user_id=user.id,
        analysis_type=AnalysisType.INTERVIEW_QUESTIONS,
        resume_id=source.resume_id,
        application_id=source.application_id,
        title=f"Interview prep · {role}"[:200],
        job_description=job_description,
        input_hash=input_hash,
        result=payload,
        model_name=results[0].model,
        prompt_tokens=usage.prompt_tokens,
        output_tokens=usage.output_tokens,
        total_tokens=usage.total_tokens,
    )
    db.add(prep)
    db.commit()
    db.refresh(prep)
    return prep, False


def save_prep_progress(db: Session, user: User, prep_id, progress: InterviewPrepProgress) -> dict:
    prep = get_owned(db, AIAnalysis, prep_id, user, "Interview prep")
    if prep.analysis_type != AnalysisType.INTERVIEW_QUESTIONS:
        raise AIInputError("This is not an interview prep set.")
    valid = {q.get("id") for q in prep.result.get("questions", []) if q.get("id")}
    saved = {
        "practiced": sorted({i for i in progress.practiced if i in valid}),
        "bookmarked": sorted({i for i in progress.bookmarked if i in valid}),
    }
    prep.result = {**prep.result, "progress": saved}  # a NEW dict, so SQLAlchemy sees the JSONB change
    db.commit()
    return saved
