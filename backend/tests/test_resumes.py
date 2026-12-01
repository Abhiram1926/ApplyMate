"""Resume upload/validation/ownership tests. Real PDFs are generated with PyMuPDF."""

import pymupdf
import pytest

from app.core.config import get_settings

RESUMES = "/api/v1/resumes"


def make_pdf(text: str = "Jane Doe\nPython, FastAPI, React, PostgreSQL", pages: int = 1) -> bytes:
    document = pymupdf.open()
    for number in range(pages):
        page = document.new_page()
        page.insert_text((72, 72), f"{text}\nPage {number + 1}")
    data = document.tobytes()
    document.close()
    return data


def upload(client, headers, data: bytes, filename="resume.pdf", title=None, content_type="application/pdf"):
    form = {"title": title} if title else {}
    return client.post(RESUMES, headers=headers, files={"file": (filename, data, content_type)}, data=form)


def test_upload_extracts_text_and_first_resume_is_default(client, auth_headers):
    response = upload(client, auth_headers, make_pdf(), filename="Jane Doe CV.pdf")
    assert response.status_code == 201, response.text
    resume = response.json()
    assert resume["title"] == "Jane Doe CV"
    assert resume["page_count"] == 1
    assert resume["is_default"] is True
    assert resume["text_length"] > 0
    assert "file_data" not in resume  # bytes are never in JSON responses

    detail = client.get(f"{RESUMES}/{resume['id']}", headers=auth_headers).json()
    assert "FastAPI" in detail["extracted_text"]


@pytest.mark.parametrize(
    ("data", "filename", "content_type", "message"),
    [
        (b"Hello, I am a text file", "resume.pdf", "application/pdf", "not a valid PDF"),  # renamed .txt
        (b"MZ\x90\x00 fake exe", "resume.pdf", "application/pdf", "not a valid PDF"),  # renamed program
        (b"%PDF-1.7 but garbage after the header", "resume.pdf", "application/pdf", "could not be read"),
        (b"", "resume.pdf", "application/pdf", "empty"),
    ],
)
def test_upload_rejects_fake_or_broken_pdfs(client, auth_headers, data, filename, content_type, message):
    response = upload(client, auth_headers, data, filename=filename, content_type=content_type)
    assert response.status_code == 422
    assert message in response.json()["error"]["message"]


def test_upload_rejects_password_protected_pdf(client, auth_headers):
    document = pymupdf.open()
    document.new_page().insert_text((72, 72), "secret")
    encrypted = document.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, owner_pw="owner", user_pw="user")
    response = upload(client, auth_headers, encrypted)
    assert response.status_code == 422
    assert "Password-protected" in response.json()["error"]["message"]


def test_upload_limits_size_and_pages(client, auth_headers, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "MAX_RESUME_PAGES", 2)
    assert "at most 2 pages" in upload(client, auth_headers, make_pdf(pages=3)).json()["error"]["message"]

    monkeypatch.setattr(settings, "MAX_RESUME_BYTES", 500)
    too_big = upload(client, auth_headers, make_pdf())
    assert too_big.status_code == 413


def test_duplicate_upload_is_rejected(client, auth_headers):
    pdf = make_pdf()
    assert upload(client, auth_headers, pdf).status_code == 201
    assert upload(client, auth_headers, pdf, filename="copy.pdf").status_code == 409


def test_filename_is_sanitized(client, auth_headers):
    response = upload(client, auth_headers, make_pdf(), filename="../../etc/passwd<script>.pdf")
    assert response.json()["original_filename"] == "passwdscript.pdf"


def test_download_returns_original_bytes(client, auth_headers):
    pdf = make_pdf()
    resume = upload(client, auth_headers, pdf).json()
    response = client.get(f"{RESUMES}/{resume['id']}/file", headers=auth_headers)
    assert response.status_code == 200
    assert response.content == pdf
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"].startswith("attachment;")
    assert "no-store" in response.headers["cache-control"]


def test_default_switching_rename_and_delete_promotes_next(client, auth_headers):
    first = upload(client, auth_headers, make_pdf("first")).json()
    second = upload(client, auth_headers, make_pdf("second"), title="Backend resume").json()
    assert second["is_default"] is False

    switched = client.put(f"{RESUMES}/{second['id']}/default", headers=auth_headers)
    assert switched.json()["is_default"] is True
    listed = client.get(RESUMES, headers=auth_headers).json()
    assert [r["id"] for r in listed if r["is_default"]] == [second["id"]]  # exactly one default

    renamed = client.put(f"{RESUMES}/{first['id']}", headers=auth_headers, json={"title": "Frontend resume"})
    assert renamed.json()["title"] == "Frontend resume"

    assert client.delete(f"{RESUMES}/{second['id']}", headers=auth_headers).status_code == 204
    remaining = client.get(RESUMES, headers=auth_headers).json()
    assert len(remaining) == 1 and remaining[0]["is_default"] is True


def test_resumes_are_private(client, auth_headers, other_auth_headers):
    resume = upload(client, auth_headers, make_pdf()).json()
    url = f"{RESUMES}/{resume['id']}"
    assert client.get(RESUMES, headers=other_auth_headers).json() == []
    assert client.get(url, headers=other_auth_headers).status_code == 404
    assert client.get(f"{url}/file", headers=other_auth_headers).status_code == 404
    assert client.put(f"{url}/default", headers=other_auth_headers).status_code == 404
    assert client.delete(url, headers=other_auth_headers).status_code == 404
    assert client.get(f"{url}/file").status_code == 401  # no token at all
