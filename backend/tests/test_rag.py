"""RAG: citations, diversification, query rewriting, /ai/ask, chat grounding, evaluation."""

from types import SimpleNamespace

from app.eval.retrieval_eval import QueryResult, load_cases, metrics, rank_documents
from app.services.ai import rag_service
from app.services.ai.errors import AIUnavailableError
from app.services.ai.rag_service import Retrieval, Source, build_retrieval_query, cited_labels, citations_for, mmr
from tests.fake_ai import FakeAIProvider
from tests.test_resumes import make_pdf, upload

AI = "/api/v1/ai"
RESUME_TEXT = "SKILLS\nReact, TypeScript, Jest\n\nPROJECTS\nApplyMate job tracker built with React and FastAPI"


def fake_source(label, title="Resume: Demo", section="Skills", content="React, TypeScript"):
    chunk = SimpleNamespace(source_type="resume", source_id="11111111-1111-1111-1111-111111111111", source_title=title, section=section, content=content, embedding=[1.0, 0.0])
    return Source(label=label, chunk=chunk, score=0.8)


# ---------- pure functions ----------


def test_cited_labels_handles_groups_and_order():
    assert cited_labels("A [S2]. B [S1, S3]. Again [S2].") == ["S2", "S1", "S3"]
    assert cited_labels("No citations here") == []


def test_invented_citations_are_removed():
    retrieval = Retrieval(query="q", sources=[fake_source("S1"), fake_source("S2")])
    answer, citations = citations_for("You know React [S1]. You led a team [S9]. Both [S2, S7].", retrieval)
    assert answer == "You know React [S1]. You led a team. Both [S2]."
    assert [c["label"] for c in citations] == ["S1", "S2"]


def test_short_follow_up_questions_are_expanded():
    assert build_retrieval_query(["Which jobs need React?", "and Docker?"]) == "Which jobs need React?\nand Docker?"
    long_question = "Which of my saved jobs mention deploying to AWS?"
    assert build_retrieval_query(["earlier", long_question]) == long_question


def test_mmr_prefers_diverse_sources():
    a = SimpleNamespace(embedding=[1.0, 0.0])
    near_duplicate = SimpleNamespace(embedding=[0.99, 0.141])
    different = SimpleNamespace(embedding=[0.0, 1.0])
    picked = mmr([(a, 0.90), (near_duplicate, 0.89), (different, 0.60)], k=2)
    assert [item[0] for item in picked] == [a, different]  # the near-duplicate is skipped


# ---------- /ai/ask ----------


def test_ask_answers_from_sources_with_citations(client, auth_headers, fake_ai):
    upload(client, auth_headers, make_pdf(RESUME_TEXT))
    fake_ai.text_responses.append("You have built React projects such as ApplyMate [S1]. You also led a large team [S9].")
    body = client.post(f"{AI}/ask", headers=auth_headers, json={"question": "What React projects have I built?"}).json()

    assert body["grounded"] is True
    assert "[S9]" not in body["answer"] and "[S1]" in body["answer"]
    assert body["citations"][0]["source_title"].startswith("Resume:")
    assert len(body["sources"]) >= 1
    prompt = fake_ai.calls[-1]["turns"][0].text
    assert "<sources>" in prompt and '<source id="S1"' in prompt and "Question:" in prompt
    assert "ONLY the provided sources" in fake_ai.calls[-1]["system"]


def test_ask_without_relevant_documents_does_not_call_the_llm(client, auth_headers, fake_ai):
    body = client.post(f"{AI}/ask", headers=auth_headers, json={"question": "What is my favourite colour?"}).json()
    assert body["grounded"] is False and body["citations"] == []
    assert "couldn't find" in body["answer"]
    assert fake_ai.calls == []  # retrieval found nothing, so no generation cost


def test_ask_never_uses_other_users_documents(client, auth_headers, other_auth_headers, fake_ai):
    upload(client, auth_headers, make_pdf(RESUME_TEXT))
    body = client.post(f"{AI}/ask", headers=other_auth_headers, json={"question": "What React projects have I built?"}).json()
    assert body["sources"] == [] and body["grounded"] is False


# ---------- chat with RAG ----------


def test_chat_cites_documents_and_stores_citations(client, auth_headers, fake_ai):
    upload(client, auth_headers, make_pdf(RESUME_TEXT))
    fake_ai.text_responses.append("Your resume lists React and TypeScript [S1].")
    # The fake embedder matches shared WORDS, so the question reuses the resume's vocabulary.
    response = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "Which React, TypeScript and Jest skills do I list?"}).json()

    citations = response["assistant_message"]["citations"]
    assert citations and citations[0]["label"] == "S1"
    assert "<sources>" in fake_ai.calls[-1]["system"]

    stored = client.get(f"{AI}/chat/sessions/{response['session']['id']}", headers=auth_headers).json()
    assert stored["messages"][1]["citations"][0]["label"] == "S1"


def test_chat_without_documents_option(client, auth_headers, fake_ai):
    upload(client, auth_headers, make_pdf(RESUME_TEXT))
    embeds_before = len(fake_ai.embed_calls)
    response = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "General interview tips please", "use_documents": False}).json()
    assert response["assistant_message"]["citations"] is None
    assert "<sources>" not in fake_ai.calls[-1]["system"]
    assert len(fake_ai.embed_calls) == embeds_before  # no query embedding


def test_chat_still_answers_when_retrieval_fails(client, auth_headers, fake_ai):
    upload(client, auth_headers, make_pdf(RESUME_TEXT))
    fake_ai.embed_error = AIUnavailableError()  # embedding the question fails
    response = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "What skills do I have?"})
    assert response.status_code == 200
    assert response.json()["assistant_message"]["citations"] is None


# ---------- evaluation ----------


def test_metrics_math():
    results = [
        QueryResult("q1", ["a"], ["a", "b"]),  # rank 1
        QueryResult("q2", ["b"], ["a", "b"]),  # rank 2
        QueryResult("q3", ["c"], ["a", "b"]),  # miss
    ]
    assert metrics(results) == {"questions": 3, "hit@1": 0.333, "hit@3": 0.667, "mrr": 0.5}


def test_retrieval_eval_runs_and_baseline_does_not_regress():
    cases = load_cases()
    result = metrics(rank_documents(FakeAIProvider(), cases["documents"], cases["queries"]))
    assert result["questions"] == len(cases["queries"]) >= 10
    assert result["hit@3"] >= 0.7  # keyword-like baseline; real embeddings score higher (see learning notes)


def test_rag_constants_are_sane():
    assert rag_service.TOP_K <= rag_service.CANDIDATES
    assert 0 < rag_service.MMR_LAMBDA <= 1
