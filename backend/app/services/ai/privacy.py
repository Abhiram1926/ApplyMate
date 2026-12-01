"""Reduce personal data before text leaves our server.

The AI needs skills and experience, NOT your email, phone number or profile links.
Redacting them means less personal data is shared with a third party (and fewer tokens).
"""

import re

EMAIL = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")
URL = re.compile(r"\b(?:https?://|www\.)\S+|\b(?:linkedin|github)\.com/\S+", re.IGNORECASE)
# 8+ digits, optionally with +, spaces, dashes, dots or brackets: phone-like sequences.
PHONE = re.compile(r"(?<!\w)\+?\d[\d\s().-]{7,}\d(?!\w)")


def redact_personal_info(text: str) -> str:
    text = EMAIL.sub("[email]", text)
    text = URL.sub("[link]", text)
    text = PHONE.sub("[phone]", text)
    return text


def prepare_text(text: str, max_chars: int) -> str:
    """Redact, normalize whitespace and cap the length (token and cost control)."""
    cleaned = re.sub(r"[ \t]+", " ", redact_personal_info(text or "")).strip()
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars] + "\n[...truncated]"
    return cleaned
