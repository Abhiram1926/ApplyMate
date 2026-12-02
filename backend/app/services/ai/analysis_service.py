"""Resume analysis + job match: pick inputs, reuse cached results, call AI, score, store."""

import hashlib
import re
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session, undefer

from app.core.config import get_settings
from app.core.errors import NotFoundError
from app.models import AIAnalysis, JobApplication, Resume, User
from app.models.enums import AnalysisType
from app.schemas.ai import AnalysisRequest
from app.schemas.common import PaginationParams
from app.services.ai.errors import AIInputError
from app.services.ai.privacy import prepare_text
from app.services.ai import truthfulness
from app.services.ai.prompts import JOB_MATCH_SYSTEM, RESUME_ANALYSIS_SYSTEM, RESUME_OPTIMIZATION_SYSTEM, resume_job_prompt
from app.services.ai.provider import AIProvider, AIResult
from app.services.ai.schemas import DISCLAIMER, JobMatchAI, ResumeAnalysisAI, ResumeOptimizationAI, keyword_score, requirement_score
from app.services.ownership import get_owned

MIN_JOB_DESCRIPTION_CHARS = 50


def _load_resume(db: Session, user: User, resume_id: uuid.UUID | None) -> Resume:
    query = select(Resume).options(undefer(Resume.extracted_text)).where(Resume.user_id == user.id)
    query = query.where(Resume.id == resume_id) if resume_id else query.where(Resume.is_default.is_(True))
    resume = db.scalar(query)
    if resume is None:
        if resume_id:
            raise NotFoundError("Resume not found")
        raise AIInputError("Upload a resume first. The analysis compares your resume with the job description.")
    if not (resume.extracted_text or "").strip():
        raise AIInputError("This resume has no readable text (it may be a scanned image). Upload a text-based PDF.")
    return resume


def resolve_inputs(db: Session, user: User, request: AnalysisRequest) -> tuple[Resume, JobApplication | None, str]:
    resume = _load_resume(db, user, request.resume_id)
    application = get_owned(db, JobApplication, request.application_id, user, "Application") if request.application_id else None
    job_description = request.job_description or (application.job_description if application else None) or ""
    if len(job_description.strip()) < MIN_JOB_DESCRIPTION_CHARS:
        if application and not request.job_description:
            raise AIInputError("This application has no job description saved. Edit it and paste the description first.")
        raise AIInputError(f"The job description is too short. Paste at least {MIN_JOB_DESCRIPTION_CHARS} characters.")
    return resume, application, job_description.strip()


def _input_hash(kind: AnalysisType, resume: Resume, job_description: str, model: str) -> str:
    normalized = re.sub(r"\s+", " ", job_description).strip().lower()
    return hashlib.sha256(f"{kind}|{resume.sha256}|{normalized}|{model}".encode()).hexdigest()


def _title(application: JobApplication | None, job_description: str) -> str:
    if application:
        return f"{application.job_title} @ {application.company.name}"[:200]
    first_line = next((line.strip() for line in job_description.splitlines() if line.strip()), "Job description")
    return (first_line[:80] + "…") if len(first_line) > 80 else first_line


def run_analysis(db: Session, user: User, provider: AIProvider, request: AnalysisRequest, kind: AnalysisType):
    """Returns (AIAnalysis, cached: bool)."""
    resume, application, job_description = resolve_inputs(db, user, request)
    input_hash = _input_hash(kind, resume, job_description, provider.model_name)

    # Don't make unnecessary AI calls: identical inputs -> reuse the stored result.
    if not request.force:
        cached = db.scalar(
            select(AIAnalysis)
            .where(AIAnalysis.user_id == user.id, AIAnalysis.analysis_type == kind, AIAnalysis.input_hash == input_hash)
            .order_by(AIAnalysis.created_at.desc())
            .limit(1)
        )
        if cached:
            return cached, True

    max_chars = get_settings().AI_MAX_INPUT_CHARS
    prompt = resume_job_prompt(prepare_text(resume.extracted_text, max_chars), prepare_text(job_description, max_chars), user.target_role)

    # The AI drafts; OUR code then checks every claim against the real resume text
    # (truthfulness.py) and only then computes the score from the corrected data.
    result: AIResult
    breakdown: dict | None
    if kind == AnalysisType.RESUME_ANALYSIS:
        result = provider.generate_json(system=RESUME_ANALYSIS_SYSTEM, prompt=prompt, schema=ResumeAnalysisAI)
        check = truthfulness.verify_resume_analysis(result.data, resume.extracted_text)
        breakdown = keyword_score(result.data.keywords)
    elif kind == AnalysisType.JOB_MATCH:
        result = provider.generate_json(system=JOB_MATCH_SYSTEM, prompt=prompt, schema=JobMatchAI)
        check = truthfulness.verify_job_match(result.data, resume.extracted_text)
        breakdown = requirement_score(result.data.requirements)
    else:
        result = provider.generate_json(system=RESUME_OPTIMIZATION_SYSTEM, prompt=prompt, schema=ResumeOptimizationAI, temperature=0.3)
        check = truthfulness.verify_optimization(result.data, resume.extracted_text, job_description)
        breakdown = None

    analysis = AIAnalysis(
        user_id=user.id,
        analysis_type=kind,
        resume_id=resume.id,
        application_id=application.id if application else None,
        title=_title(application, job_description),
        job_description=job_description,
        input_hash=input_hash,
        match_score=breakdown["score"] if breakdown else None,
        result=result.data.model_dump()
        | {"score_breakdown": breakdown, "truthfulness": check, "disclaimer": DISCLAIMER, "resume_title": resume.title},
        model_name=result.model,
        prompt_tokens=result.usage.prompt_tokens,
        output_tokens=result.usage.output_tokens,
        total_tokens=result.usage.total_tokens,
    )
    db.add(analysis)
    db.commit()
    db.refresh(analysis)
    return analysis, False


def list_analyses(db: Session, user: User, params: PaginationParams, kinds: list[AnalysisType] | None = None, application_id: uuid.UUID | None = None):
    query = select(AIAnalysis).where(AIAnalysis.user_id == user.id)
    if kinds:
        query = query.where(AIAnalysis.analysis_type.in_(kinds))
    if application_id:
        query = query.where(AIAnalysis.application_id == application_id)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    items = db.scalars(query.order_by(AIAnalysis.created_at.desc()).offset(params.offset).limit(params.page_size)).all()
    return items, total


def get_analysis(db: Session, user: User, analysis_id: uuid.UUID) -> AIAnalysis:
    return get_owned(db, AIAnalysis, analysis_id, user, "Analysis")


def delete_analysis(db: Session, user: User, analysis_id: uuid.UUID) -> None:
    db.delete(get_analysis(db, user, analysis_id))
    db.commit()


def record_usage_total(db: Session, user: User) -> int:
    """Total tokens this user has used across stored AI results (shown in the UI for awareness)."""
    return db.scalar(select(func.coalesce(func.sum(AIAnalysis.total_tokens), 0)).where(AIAnalysis.user_id == user.id)) or 0
