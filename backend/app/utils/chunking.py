"""Split long documents into overlapping chunks for embedding.

Why chunk at all?
  - Embedding models have an input limit (gemini-embedding-001: 2,048 tokens).
  - One vector for a whole resume blurs everything together; a vector per section
    ("Projects", "Skills") lets search find the PART that matches.

Strategy (simple and explainable):
  1. Split into sections at recognised headings (SKILLS, Experience:, Requirements...).
  2. Inside a section, pack whole paragraphs into chunks of up to `max_chars`.
  3. A paragraph longer than that is split at sentence boundaries (hard cut as last resort).
  4. Each new chunk in the same section starts with the last ~`overlap` characters of
     the previous one, so a sentence cut at a boundary still appears with its context.
"""

import re
from dataclasses import dataclass

HEADING = re.compile(
    r"^(?:#+\s*)?(summary|profile|about me|objective|skills|technical skills|core skills|experience|work experience|"
    r"professional experience|employment|projects|personal projects|education|certifications?|achievements|awards|"
    r"publications|responsibilities|requirements|qualifications|preferred qualifications|nice to have|"
    r"what you(?:'|’)ll do|what we offer|about (?:the )?(?:role|job|team|company|us)|benefits|notes)\s*:?\s*$",
    re.IGNORECASE,
)
SENTENCE_END = re.compile(r"(?<=[.!?])\s+")


@dataclass(frozen=True)
class Chunk:
    index: int
    section: str | None
    content: str


def split_sections(text: str) -> list[tuple[str | None, str]]:
    sections: list[tuple[str | None, list[str]]] = [(None, [])]
    for line in text.splitlines():
        match = HEADING.match(line.strip())
        if match:
            sections.append((match.group(1).strip().title(), []))
        else:
            sections[-1][1].append(line)
    return [(name, "\n".join(lines).strip()) for name, lines in sections if "\n".join(lines).strip()]


def _pieces(paragraph: str, max_chars: int) -> list[str]:
    """A paragraph that fits -> itself; too long -> sentence groups; one giant sentence -> hard slices."""
    if len(paragraph) <= max_chars:
        return [paragraph]
    pieces, current = [], ""
    for sentence in SENTENCE_END.split(paragraph):
        while len(sentence) > max_chars:  # no sentence boundaries at all
            pieces.append(sentence[:max_chars])
            sentence = sentence[max_chars:]
        if current and len(current) + 1 + len(sentence) > max_chars:
            pieces.append(current)
            current = sentence
        else:
            current = f"{current} {sentence}".strip()
    if current:
        pieces.append(current)
    return pieces


def _tail(text: str, overlap: int) -> str:
    """The last ~`overlap` characters, starting at a word boundary."""
    if overlap <= 0 or len(text) <= overlap:
        return ""
    tail = text[-overlap:]
    return tail[tail.find(" ") + 1 :] if " " in tail else tail


def chunk_text(text: str, max_chars: int = 1000, overlap: int = 150) -> list[Chunk]:
    chunks: list[Chunk] = []
    for section, body in split_sections(text or ""):
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
        current = ""
        for paragraph in paragraphs:
            for piece in _pieces(paragraph, max_chars):
                if current and len(current) + 2 + len(piece) > max_chars:
                    chunks.append(Chunk(len(chunks), section, current))
                    carry = _tail(current, overlap)
                    current = f"{carry} {piece}".strip() if carry else piece
                else:
                    current = f"{current}\n\n{piece}" if current else piece
        if current:
            chunks.append(Chunk(len(chunks), section, current))
    return chunks
