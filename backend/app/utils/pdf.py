"""Safe PDF validation and text extraction with PyMuPDF.

NEVER trust the filename (`resume.pdf` can be anything) or the MIME type the browser
sends (the client chooses it). We check the actual bytes:
  1. size limit
  2. "magic bytes": real PDF files start with %PDF-
  3. PyMuPDF must be able to open it as a PDF
  4. not password-protected, page limit
Only then do we extract text.
"""

import re
import unicodedata
from dataclasses import dataclass
from pathlib import PurePath

import pymupdf

PDF_MAGIC = b"%PDF-"
MAX_EXTRACTED_CHARS = 100_000


class PDFValidationError(ValueError):
    """The upload is not an acceptable PDF. The message is safe to show to users."""


@dataclass
class ExtractedPDF:
    text: str
    page_count: int


def validate_and_extract(data: bytes, *, max_bytes: int, max_pages: int) -> ExtractedPDF:
    if not data:
        raise PDFValidationError("The file is empty.")
    if len(data) > max_bytes:
        raise PDFValidationError(f"The file is too large. Maximum size is {max_bytes // (1024 * 1024)} MB.")
    if not data.startswith(PDF_MAGIC):
        raise PDFValidationError("Only PDF files are allowed. This file is not a valid PDF.")

    try:
        document = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:  # corrupted or disguised file
        raise PDFValidationError("The PDF could not be read. It may be damaged.") from exc

    with document:
        if document.needs_pass or document.is_encrypted:
            raise PDFValidationError("Password-protected PDFs are not supported. Please upload an unlocked copy.")
        if document.page_count == 0:
            raise PDFValidationError("The PDF has no pages.")
        if document.page_count > max_pages:
            raise PDFValidationError(f"Resumes can have at most {max_pages} pages.")
        page_count = document.page_count  # read while the document is still open
        text = "\n".join(page.get_text("text") for page in document)

    return ExtractedPDF(text=clean_text(text), page_count=page_count)


def clean_text(text: str) -> str:
    """Normalize extracted text so it is safe to store and cheap to send to the AI."""
    text = text.replace("\x00", "")  # PostgreSQL TEXT cannot store NUL characters
    text = unicodedata.normalize("NFKC", text)  # e.g. ligature "ﬁ" -> "fi"
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()[:MAX_EXTRACTED_CHARS]


def safe_display_filename(filename: str | None) -> str:
    """Keep only the base name, remove control characters, cap length. Display-only, never a path."""
    name = PurePath((filename or "resume.pdf").replace("\\", "/")).name
    name = "".join(char for char in name if char.isprintable() and char not in '"<>|')
    return (name or "resume.pdf")[:255]
