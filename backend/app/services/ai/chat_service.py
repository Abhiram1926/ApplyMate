"""AI career assistant: chat sessions and messages.

Only the authenticated user's own sessions are ever loaded (get_owned).
The optional "job search context" is a SHORT summary (statuses, titles, companies)
of the user's own applications: no notes, no resumes, no contact details.
"""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import ChatMessage, ChatSession, JobApplication, User
from app.models.enums import ChatRole
from app.schemas.ai import ChatRequest
from app.services.ai import rag_service
from app.services.ai.prompts import CAREER_ASSISTANT_SYSTEM, CITATION_RULES, sources_block
from app.services.ai.provider import AIProvider, ChatTurn
from app.services.ownership import get_owned

HISTORY_LIMIT = 20  # only the latest messages are sent (keeps token usage bounded)


def _title_from(message: str) -> str:
    first_line = message.strip().splitlines()[0]
    return (first_line[:60] + "…") if len(first_line) > 60 else first_line


def job_search_context(db: Session, user: User) -> str:
    counts = dict(
        db.execute(
            select(JobApplication.status, func.count()).where(JobApplication.user_id == user.id).group_by(JobApplication.status)
        ).all()
    )
    recent = db.scalars(
        select(JobApplication).where(JobApplication.user_id == user.id).order_by(JobApplication.created_at.desc()).limit(10)
    ).unique().all()
    lines = []
    if user.target_role:
        lines.append(f"Target role: {user.target_role}")
    lines.append("Applications by status: " + (", ".join(f"{status}: {count}" for status, count in counts.items()) or "none yet"))
    for application in recent:
        lines.append(f"- {application.job_title} at {application.company.name} ({application.status})")
    return "\n".join(lines)


def send_message(db: Session, user: User, provider: AIProvider, request: ChatRequest):
    if request.session_id:
        session = get_owned(db, ChatSession, request.session_id, user, "Conversation")
    else:
        session = ChatSession(user_id=user.id, title=_title_from(request.message))
        db.add(session)
        db.flush()

    user_message = ChatMessage(session_id=session.id, role=ChatRole.USER, content=request.message.strip())
    db.add(user_message)
    db.flush()

    history = db.scalars(
        select(ChatMessage).where(ChatMessage.session_id == session.id).order_by(ChatMessage.created_at.desc(), ChatMessage.id).limit(HISTORY_LIMIT)
    ).all()
    turns = [ChatTurn(role="user" if m.role == ChatRole.USER else "model", text=m.content) for m in reversed(history)]

    system = CAREER_ASSISTANT_SYSTEM
    if request.include_job_search_context:
        system += f"\n\n<user_context>\n{job_search_context(db, user)}\n</user_context>"

    # RAG: fetch the passages of the user's own documents most relevant to this turn.
    retrieval = None
    if request.use_documents:
        user_texts = [turn.text for turn in turns if turn.role == "user"]
        retrieval = rag_service.safe_retrieve(db, user, provider, rag_service.build_retrieval_query(user_texts))
        if retrieval.sources:
            system += f"\n\n{CITATION_RULES}\n\n{sources_block(retrieval)}"

    try:
        result = provider.generate_text(system=system, turns=turns)
    except Exception:
        # Don't keep a half conversation (question without answer) if the AI fails.
        db.rollback()
        raise

    content, citations = result.data, []
    if retrieval and retrieval.sources:
        content, citations = rag_service.citations_for(result.data, retrieval)
    assistant_message = ChatMessage(
        session_id=session.id, role=ChatRole.ASSISTANT, content=content, total_tokens=result.usage.total_tokens, citations=citations or None
    )
    db.add(assistant_message)
    session.updated_at = func.now()  # adding messages doesn't touch the session row by itself
    db.commit()
    db.refresh(session)
    db.refresh(user_message)
    db.refresh(assistant_message)
    return session, user_message, assistant_message


def list_sessions(db: Session, user: User) -> list[ChatSession]:
    return db.scalars(select(ChatSession).where(ChatSession.user_id == user.id).order_by(ChatSession.updated_at.desc()).limit(100)).all()


def get_session(db: Session, user: User, session_id: uuid.UUID) -> ChatSession:
    return get_owned(db, ChatSession, session_id, user, "Conversation")


def rename_session(db: Session, user: User, session_id: uuid.UUID, title: str) -> ChatSession:
    session = get_session(db, user, session_id)
    session.title = title
    db.commit()
    db.refresh(session)
    return session


def delete_session(db: Session, user: User, session_id: uuid.UUID) -> None:
    db.delete(get_session(db, user, session_id))
    db.commit()
