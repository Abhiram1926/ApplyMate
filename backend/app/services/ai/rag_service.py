"""Retrieval-Augmented Generation (RAG).

    question ──embed──▶ nearest chunks (pgvector, this user only)
             ──MMR──▶ a diverse top-k within a character budget
             ──numbered as [S1]..[Sk]──▶ prompt "answer ONLY from these sources, cite them"
             ──LLM──▶ answer with [S#] markers ──validate──▶ citations that really exist

Why RAG instead of sending whole documents?
  - Precision: the model sees the 5 most relevant passages, not 40 pages.
  - Cost: far fewer input tokens.
  - Trust: every claim points at a source the user can open.
"""

import logging
import re
from dataclasses import dataclass, field

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models import DocumentChunk, User
from app.models.enums import DocumentSourceType
from app.services.ai.privacy import prepare_text
from app.services.ai.prompts import RAG_ANSWER_SYSTEM, sources_block
from app.services.ai.provider import AIProvider, ChatTurn
from app.services.ai.search_service import search_chunks

logger = logging.getLogger("applymate.ai.rag")

CANDIDATES = 20  # fetched from the index
TOP_K = 5  # kept after diversification
MIN_SCORE = 0.3  # cosine similarity floor: below this a chunk is noise, not evidence
MAX_CONTEXT_CHARS = 8000  # budget for all sources together (tokens = cost)
MMR_LAMBDA = 0.7  # 1.0 = pure relevance, 0.0 = pure diversity

CITATION_GROUP = re.compile(r"\[(S\d+(?:\s*,\s*S\d+)*)\]")


@dataclass
class Source:
    label: str  # "S1"
    chunk: DocumentChunk
    score: float

    def citation(self) -> dict:
        return {
            "label": self.label,
            "source_type": self.chunk.source_type,
            "source_id": str(self.chunk.source_id),
            "source_title": self.chunk.source_title,
            "section": self.chunk.section,
            "snippet": self.chunk.content[:240],
            "score": round(self.score, 4),
        }


@dataclass
class Retrieval:
    query: str
    sources: list[Source] = field(default_factory=list)


def _dot(a, b) -> float:
    return sum(float(x) * float(y) for x, y in zip(a, b))


def mmr(candidates: list[tuple[DocumentChunk, float]], k: int, lam: float = MMR_LAMBDA) -> list[tuple[DocumentChunk, float]]:
    """Maximal Marginal Relevance: repeatedly pick the chunk that is relevant to the query
    AND least similar to what is already picked. Stops three overlapping chunks from the same
    section filling every slot. Vectors are unit length, so a dot product = cosine similarity."""
    selected: list[tuple[DocumentChunk, float]] = []
    remaining = list(candidates)
    while remaining and len(selected) < k:
        def gain(item):
            redundancy = max((_dot(item[0].embedding, chosen[0].embedding) for chosen in selected), default=0.0)
            return lam * item[1] - (1 - lam) * redundancy

        best = max(remaining, key=gain)
        selected.append(best)
        remaining.remove(best)
    return selected


def retrieve(db: Session, user: User, provider: AIProvider, query: str, *, source_types: list[DocumentSourceType] | None = None, k: int = TOP_K) -> Retrieval:
    query = prepare_text(query, 2000)
    query_vector = provider.embed([query], task_type="RETRIEVAL_QUERY")[0]
    rows = search_chunks(db, user, query_vector, source_types=source_types, limit=CANDIDATES)
    candidates = [(chunk, 1 - float(distance)) for chunk, distance in rows if 1 - float(distance) >= MIN_SCORE]

    sources, used = [], 0
    for chunk, score in mmr(candidates, k):
        if used + len(chunk.content) > MAX_CONTEXT_CHARS:
            break
        used += len(chunk.content)
        sources.append(Source(label=f"S{len(sources) + 1}", chunk=chunk, score=score))
    return Retrieval(query=query, sources=sources)


def safe_retrieve(db: Session, user: User, provider: AIProvider, query: str, **kwargs) -> Retrieval:
    """Retrieval is a bonus in chat: if embedding fails, answer without documents."""
    try:
        return retrieve(db, user, provider, query, **kwargs)
    except AppError as exc:
        logger.warning("Retrieval skipped: %s", exc.message)
        return Retrieval(query=query)


def cited_labels(answer: str) -> list[str]:
    """'... [S1] ... [S2, S3]' -> ['S1', 'S2', 'S3'] in order of first appearance."""
    labels: list[str] = []
    for group in CITATION_GROUP.findall(answer):
        for label in re.findall(r"S\d+", group):
            if label not in labels:
                labels.append(label)
    return labels


def citations_for(answer: str, retrieval: Retrieval) -> tuple[str, list[dict]]:
    """Keep only citations that point at a real source; remove invented ones like [S9]."""
    by_label = {source.label: source for source in retrieval.sources}
    valid = [label for label in cited_labels(answer) if label in by_label]

    def clean(match: re.Match) -> str:
        kept = [label for label in re.findall(r"S\d+", match.group(1)) if label in by_label]
        return f"[{', '.join(kept)}]" if kept else ""

    cleaned = CITATION_GROUP.sub(clean, answer)
    return re.sub(r"[ \t]+([.,;:])", r"\1", cleaned).strip(), [by_label[label].citation() for label in valid]


def build_retrieval_query(messages: list[str]) -> str:
    """Follow-ups like 'and Docker?' mean little alone, so a short question is joined
    with the previous one before searching (a simple form of query rewriting)."""
    latest = messages[-1]
    if len(latest.split()) < 6 and len(messages) >= 2:
        return f"{messages[-2]}\n{latest}"
    return latest


def answer_question(db: Session, user: User, provider: AIProvider, question: str, source_types=None) -> dict:
    """Stateless 'Ask my documents'."""
    retrieval = retrieve(db, user, provider, question, source_types=source_types)
    if not retrieval.sources:
        return {
            "answer": "I couldn't find anything relevant in your resumes or job descriptions. Try rephrasing, or check the search index is up to date.",
            "grounded": False,
            "citations": [],
            "sources": [],
        }
    prompt = f"{sources_block(retrieval)}\n\nQuestion: {prepare_text(question, 2000)}"
    result = provider.generate_text(system=RAG_ANSWER_SYSTEM, turns=[ChatTurn(role="user", text=prompt)], temperature=0.2)
    answer, citations = citations_for(result.data, retrieval)
    return {
        "answer": answer,
        "grounded": bool(citations),
        "citations": citations,
        "sources": [source.citation() for source in retrieval.sources],
        "total_tokens": result.usage.total_tokens,
    }
