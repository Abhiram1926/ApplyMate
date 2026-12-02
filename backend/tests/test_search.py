"""Embeddings + pgvector: chunking, indexing, semantic search, similarity, privacy, failures."""

from sqlalchemy import func, select

from app.models import DocumentChunk
from app.services.ai.errors import AIUnavailableError
from app.utils.chunking import chunk_text, split_sections
from tests.test_resumes import make_pdf, upload

API = "/api/v1"

REACT_JD = "We need a React developer. You will build React components with TypeScript, write Jest tests and use REST APIs."
CHEF_JD = "Pastry chef wanted. Bake croissants, bread and desserts in a busy French bakery kitchen."
REACT_2_JD = "Frontend role: React and TypeScript single-page apps, component testing with Jest, consuming REST APIs."


def make_app(client, headers, title, jd, company="Acme", **extra):
    response = client.post(f"{API}/applications", headers=headers, json={"company_name": company, "job_title": title, "job_description": jd} | extra)
    assert response.status_code == 201, response.text
    return response.json()


def chunk_count(db_session, **filters):
    query = select(func.count()).select_from(DocumentChunk)
    for column, value in filters.items():
        query = query.where(getattr(DocumentChunk, column) == value)
    return db_session.scalar(query)


# ---------- chunking (pure functions) ----------


def test_split_sections_detects_headings():
    text = "Jane Doe\n\nSKILLS\nReact, Python\n\nExperience:\nIntern at Acme\n\nProjects\nApplyMate"
    assert [name for name, _ in split_sections(text)] == [None, "Skills", "Experience", "Projects"]


def test_chunks_respect_size_and_overlap():
    paragraphs = "\n\n".join(f"Paragraph {n} " + "word " * 60 for n in range(10))
    chunks = chunk_text(paragraphs, max_chars=500, overlap=100)
    assert len(chunks) > 3
    assert all(len(c.content) <= 600 for c in chunks)  # max + carried overlap
    assert [c.index for c in chunks] == list(range(len(chunks)))
    # The start of each later chunk repeats the end of the previous one.
    assert chunks[1].content.split()[0] in chunks[0].content


def test_giant_sentence_is_hard_split_and_empty_text_gives_nothing():
    assert len(chunk_text("x" * 2500, max_chars=1000)) == 3
    assert chunk_text("") == [] and chunk_text("   \n\n ") == []


# ---------- indexing ----------


def test_upload_indexes_resume_and_redacts_pii(client, auth_headers, fake_ai, db_session):
    resume = upload(client, auth_headers, make_pdf("SKILLS\nReact and TypeScript\nEmail jane@example.com")).json()
    assert chunk_count(db_session, source_id=resume["id"]) >= 1
    stored = db_session.scalars(select(DocumentChunk.content).where(DocumentChunk.source_id == resume["id"])).all()
    assert all("jane@example.com" not in content for content in stored)
    task, texts = fake_ai.embed_calls[0]
    assert task == "RETRIEVAL_DOCUMENT" and texts[0].startswith("Resume: ")  # contextual header

    status = client.get(f"{API}/search/status", headers=auth_headers).json()
    assert (status["indexed_sources"], status["stale_sources"]) == (1, 0)


def test_unchanged_text_is_not_re_embedded(client, auth_headers, fake_ai):
    app = make_app(client, auth_headers, "React Developer", REACT_JD)
    calls_after_create = len(fake_ai.embed_calls)

    # Status change: searchable text unchanged -> no AI call, index not stale.
    client.patch(f"{API}/applications/{app['id']}/status", headers=auth_headers, json={"status": "interview"})
    client.put(f"{API}/applications/{app['id']}", headers=auth_headers, json={"company_name": "Acme", "job_title": "React Developer", "job_description": REACT_JD, "status": "offer"})
    assert len(fake_ai.embed_calls) == calls_after_create
    assert client.get(f"{API}/search/status", headers=auth_headers).json()["stale_sources"] == 0

    # Real text change -> re-embedded.
    client.put(f"{API}/applications/{app['id']}", headers=auth_headers, json={"company_name": "Acme", "job_title": "React Developer", "job_description": REACT_JD + " Next.js is a plus."})
    assert len(fake_ai.embed_calls) == calls_after_create + 1


def test_title_only_application_is_not_indexed(client, auth_headers, fake_ai, db_session):
    app = client.post(f"{API}/applications", headers=auth_headers, json={"company_name": "Acme", "job_title": "Dev"}).json()
    assert chunk_count(db_session, source_id=app["id"]) == 0


# ---------- search ----------


def test_semantic_search_ranks_by_meaning_and_filters(client, auth_headers, fake_ai):
    react = make_app(client, auth_headers, "React Developer", REACT_JD)
    make_app(client, auth_headers, "Pastry Chef", CHEF_JD, company="Boulangerie")
    upload(client, auth_headers, make_pdf("SKILLS\nReact, TypeScript, Jest testing"))

    body = client.post(f"{API}/search", headers=auth_headers, json={"query": "react typescript testing"}).json()
    assert body["results"][0]["source_type"] in ("application", "resume")
    assert "Chef" not in body["results"][0]["source_title"]
    assert body["results"][0]["score"] > body["results"][-1]["score"]
    assert fake_ai.embed_calls[-1][0] == "RETRIEVAL_QUERY"

    only_jobs = client.post(f"{API}/search", headers=auth_headers, json={"query": "react", "source_types": ["application"]}).json()
    assert {r["source_type"] for r in only_jobs["results"]} == {"application"}
    assert only_jobs["results"][0]["source_id"] == react["id"]


def test_search_never_returns_other_users_chunks(client, auth_headers, other_auth_headers, fake_ai):
    make_app(client, auth_headers, "React Developer", REACT_JD)
    bob = client.post(f"{API}/search", headers=other_auth_headers, json={"query": "react typescript"}).json()
    assert bob["results"] == []


def test_similar_applications_uses_stored_vectors(client, auth_headers, other_auth_headers, fake_ai):
    react = make_app(client, auth_headers, "React Developer", REACT_JD)
    react_2 = make_app(client, auth_headers, "Frontend Engineer", REACT_2_JD, company="Globex")
    make_app(client, auth_headers, "Pastry Chef", CHEF_JD, company="Boulangerie")
    calls = len(fake_ai.embed_calls)

    similar = client.get(f"{API}/search/similar-applications/{react['id']}", headers=auth_headers).json()
    assert similar[0]["id"] == react_2["id"] and similar[0]["company_name"] == "Globex"
    assert all(item["id"] != react["id"] for item in similar)  # never itself
    assert len(fake_ai.embed_calls) == calls  # no AI call needed

    assert client.get(f"{API}/search/similar-applications/{react['id']}", headers=other_auth_headers).status_code == 404


# ---------- lifecycle & failures ----------


def test_deleting_sources_removes_their_chunks(client, auth_headers, fake_ai, db_session):
    app = make_app(client, auth_headers, "React Developer", REACT_JD)
    resume = upload(client, auth_headers, make_pdf("React developer resume")).json()
    client.delete(f"{API}/applications/{app['id']}", headers=auth_headers)
    client.delete(f"{API}/resumes/{resume['id']}", headers=auth_headers)
    assert chunk_count(db_session) == 0


def test_ai_failure_does_not_break_saving_and_reindex_repairs(client, auth_headers, fake_ai):
    fake_ai.embed_error = AIUnavailableError()
    make_app(client, auth_headers, "React Developer", REACT_JD)  # still 201
    assert client.get(f"{API}/search/status", headers=auth_headers).json()["stale_sources"] == 1

    fake_ai.embed_error = None
    result = client.post(f"{API}/search/reindex", headers=auth_headers).json()
    assert result["chunks_embedded"] >= 1
    assert client.get(f"{API}/search/status", headers=auth_headers).json()["stale_sources"] == 0


def test_without_ai_key_saving_works_and_search_says_not_configured(client, auth_headers):
    make_app(client, auth_headers, "React Developer", REACT_JD)
    status = client.get(f"{API}/search/status", headers=auth_headers).json()
    assert status["configured"] is False and status["total_chunks"] == 0
    assert client.post(f"{API}/search", headers=auth_headers, json={"query": "react"}).json()["error"]["code"] == "ai_not_configured"
