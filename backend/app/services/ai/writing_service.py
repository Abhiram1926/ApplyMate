"""Writing drafts: a cover letter, a follow-up email or a thank-you email for one application.

Same honesty idea as Optimize: the AI drafts from the resume, then OUR code checks every sentence.
A sentence is removed (and the user is told why) when it claims
  - a skill or tool from the job description that is not in the resume, or
  - a number that is in neither the resume nor the user's own notes.
Saying you are keen to LEARN something is fine, and the company, role and recipient names are of
course allowed. Drafts are not stored: they are returned for the user to edit and copy.
"""

import re

from sqlalchemy.orm import Session

from app.models import JobApplication, User
from app.schemas.ai import WritingDraftRequest
from app.services.ai import truthfulness
from app.services.ai.analysis_service import _load_resume
from app.services.ai.privacy import prepare_text
from app.services.ai.prompts import WRITING_DRAFT_SYSTEM
from app.services.ai.provider import AIProvider
from app.services.ai.schemas import WritingDraftAI
from app.services.ownership import get_owned

KIND_LABELS = {"cover_letter": "cover letter", "follow_up_email": "follow-up email", "thank_you_email": "thank-you email"}
LEARNING = re.compile(r"\b(learn|learning|keen to|eager to|excited to (?:grow|develop)|pick up|picking up|upskill|getting started with)\b", re.I)
SENTENCE = re.compile(r"(?<=[.!?])\s+")


def _sentences(body: str) -> list[tuple[int, str]]:
    """(paragraph index, sentence) pairs, so the text can be rebuilt with its paragraphs."""
    pieces = []
    for index, paragraph in enumerate(re.split(r"\n\s*\n", body.strip())):
        for line in paragraph.split("\n"):
            pieces += [(index, sentence) for sentence in SENTENCE.split(line.strip()) if sentence]
    return pieces


def verify_draft(body: str, *, resume_text: str, job_description: str, allowed_text: str) -> tuple[str, list[dict]]:
    """Remove sentences that invent skills or numbers. Returns (clean body, removals)."""
    resume = truthfulness.Evidence.of(f"{resume_text}\n{allowed_text}")
    job = truthfulness.Evidence.of(job_description)
    numbers_source = f"{resume_text}\n{allowed_text}"
    kept: dict[int, list[str]] = {}
    removed: list[dict] = []
    for paragraph, sentence in _sentences(body):
        reason = None
        if not LEARNING.search(sentence):
            terms = truthfulness.new_technical_terms(sentence, resume, job)
            if terms:
                reason = f"It claims {', '.join(terms)}, which isn't on your resume."
        if reason is None:
            numbers = truthfulness.new_numbers(sentence, numbers_source)
            if numbers:
                reason = f"It uses the number {', '.join(numbers)}, which isn't on your resume or in your notes."
        if reason:
            removed.append({"item": sentence, "reason": reason})
        else:
            kept.setdefault(paragraph, []).append(sentence)
    # Greeting / sign-off lines stay on their own lines; sentences of one paragraph are joined again.
    paragraphs = []
    for index in sorted(kept):
        lines = kept[index]
        short_lines = all(len(line) < 60 and not line.endswith(".") for line in lines)
        paragraphs.append("\n".join(lines) if short_lines else " ".join(lines))
    return "\n\n".join(paragraphs), removed


def write_draft(db: Session, user: User, provider: AIProvider, request: WritingDraftRequest) -> dict:
    application = get_owned(db, JobApplication, request.application_id, user, "Application")
    resume = _load_resume(db, user, request.resume_id)
    job_description = application.job_description or ""
    company = application.company.name

    notes = (request.notes or "").strip()
    prompt = (
        f"Write a {KIND_LABELS[request.kind]} (kind: {request.kind}).\n"
        f"Candidate name: {user.full_name}\nRole: {application.job_title}\nCompany: {company}\n"
        f"Tone: {request.tone}\nRecipient: {request.recipient_name or '[Hiring manager]'}\n"
        f"Application status: {application.status.value}\n\n"
        f"<resume>\n{prepare_text(resume.extracted_text, 12000)}\n</resume>\n\n"
        f"<job>\n{prepare_text(job_description, 8000) or 'No job description saved: rely on the role and company only.'}\n</job>\n\n"
        f"<notes>\n{prepare_text(notes, 1000) or 'None'}\n</notes>"
    )
    result = provider.generate_json(system=WRITING_DRAFT_SYSTEM, prompt=prompt, schema=WritingDraftAI, temperature=0.5)
    draft = result.data

    allowed = " ".join(filter(None, [company, application.job_title, request.recipient_name or "", notes, user.full_name, application.location or ""]))
    body, removed = verify_draft(draft.body, resume_text=resume.extracted_text, job_description=job_description, allowed_text=allowed)
    subject = "" if request.kind == "cover_letter" else (draft.subject or f"{application.job_title} at {company}").strip()
    return {
        "kind": request.kind,
        "subject": subject,
        "body": body,
        "removed": removed,
        "resume_title": resume.title,
        "total_tokens": result.usage.total_tokens if result.usage else None,
    }
