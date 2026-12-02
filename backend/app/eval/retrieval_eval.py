"""Measure retrieval quality instead of guessing it.

For each question we know which document SHOULD come back ("relevant"). We embed all
documents the same way the app does (chunking + contextual headers), rank documents for
each question, and compute:

  Hit@k  share of questions where a relevant document is in the top k
  MRR    Mean Reciprocal Rank: average of 1 / (rank of the first relevant document);
         1.0 = always first, 0.5 = typically second

Run it (from backend/, with the venv active):
  python -m app.eval.retrieval_eval              # fake word-hashing embedder (keyword-like baseline, free)
  python -m app.eval.retrieval_eval --live       # real Gemini embeddings (uses a little quota)
"""

import argparse
import json
from dataclasses import dataclass
from pathlib import Path

from app.services.ai.indexing_service import embedding_input
from app.utils.chunking import chunk_text

CASES_FILE = Path(__file__).with_name("retrieval_cases.json")


@dataclass
class QueryResult:
    query: str
    relevant: list[str]
    ranking: list[str]  # document ids, best first

    @property
    def first_relevant_rank(self) -> int | None:
        for position, doc_id in enumerate(self.ranking, start=1):
            if doc_id in self.relevant:
                return position
        return None


def load_cases(path: Path = CASES_FILE) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def rank_documents(embedder, documents: list[dict], queries: list[dict]) -> list[QueryResult]:
    chunk_docs, inputs = [], []
    for document in documents:
        for chunk in chunk_text(document["text"]):
            chunk_docs.append(document["id"])
            inputs.append(embedding_input(document["title"], chunk.section, chunk.content))
    chunk_vectors = embedder.embed(inputs, task_type="RETRIEVAL_DOCUMENT")
    query_vectors = embedder.embed([q["query"] for q in queries], task_type="RETRIEVAL_QUERY")

    results = []
    for query, query_vector in zip(queries, query_vectors, strict=True):
        scored = sorted(
            ((sum(a * b for a, b in zip(query_vector, vector)), doc_id) for vector, doc_id in zip(chunk_vectors, chunk_docs)),
            reverse=True,
        )
        ranking: list[str] = []
        for _, doc_id in scored:  # a document ranks where its best chunk ranks
            if doc_id not in ranking:
                ranking.append(doc_id)
        results.append(QueryResult(query["query"], query["relevant"], ranking))
    return results


def metrics(results: list[QueryResult]) -> dict:
    total = len(results)
    ranks = [r.first_relevant_rank for r in results]
    return {
        "questions": total,
        "hit@1": round(sum(1 for r in ranks if r == 1) / total, 3),
        "hit@3": round(sum(1 for r in ranks if r and r <= 3) / total, 3),
        "mrr": round(sum(1 / r for r in ranks if r) / total, 3),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate ApplyMate retrieval quality")
    parser.add_argument("--live", action="store_true", help="use real Gemini embeddings")
    args = parser.parse_args()

    if args.live:
        from app.core.config import get_settings
        from app.services.ai.provider import GeminiProvider

        settings = get_settings()
        if not settings.GEMINI_API_KEY:
            raise SystemExit("GEMINI_API_KEY is not set in backend/.env")
        embedder = GeminiProvider(settings.GEMINI_API_KEY, settings.GEMINI_MODEL, 60, settings.GEMINI_EMBEDDING_MODEL)
        label = f"Gemini {settings.GEMINI_EMBEDDING_MODEL}"
    else:
        from tests.fake_ai import FakeAIProvider

        embedder, label = FakeAIProvider(), "fake word-hashing embedder (keyword baseline)"

    cases = load_cases()
    results = rank_documents(embedder, cases["documents"], cases["queries"])
    print(f"Retrieval evaluation: {label}\n")
    for result in results:
        rank = result.first_relevant_rank
        mark = "OK " if rank == 1 else ("~  " if rank and rank <= 3 else "MISS")
        print(f"  {mark} rank {rank or '-':>2}  {result.query}")
    print("\n", metrics(results))


if __name__ == "__main__":
    main()
