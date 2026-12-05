"""A readable title for a pasted job description.

People paste whole postings, so the first line is often "1. About the Company" or
"Job Description – Full Stack Developer (MERN Stack)". We look for the real role:
  1. an explicit label: "Job Title: X", "Position - X", "Role: X", "Job Description – X"
  2. a short line that names a role ("Senior Frontend Developer", "SDE Intern")
  3. a hiring sentence: "We are looking for a motivated Full Stack Developer to join…"
  4. otherwise the first meaningful line, cleaned up.
"""

import re

ROLE_WORDS = re.compile(
    r"\b(developer|engineer|intern|internship|analyst|designer|architect|scientist|specialist|consultant|"
    r"administrator|programmer|manager|lead|sde|swe|devops|tester|qa)\b",
    re.IGNORECASE,
)
LABELLED = re.compile(
    r"^(?:j?ob\s*title|position(?:\s*title)?|role|designation|title|job\s*role|opening)\s*[:\-–—|]\s*(.+)$",
    re.IGNORECASE,
)
JD_PREFIX = re.compile(r"^job\s*description\s*(?:for)?\s*[:\-–—|]?\s*(.+)$", re.IGNORECASE)
NUMBERING = re.compile(r"^\s*(?:[#*>\-•]+|\(?\d{1,2}[.)]|[a-z][.)])\s*", re.IGNORECASE)
NOT_A_TITLE = re.compile(
    r"^(about|we\b|you\b|our\b|the\b|company|overview|roles?\b|responsibilit|requirement|qualification|"
    r"location|salary|experience|skills|benefits)",
    re.IGNORECASE,
)
HIRING = re.compile(
    r"\b(?:looking for|hiring|seeking|searching for|join (?:us|our team) as)\s+(?:an?\s+)?"
    r"(.{3,120}?)(?=\s+(?:to|who|with|for|in|at|that|on)\b|[.,;]|$)",
    re.IGNORECASE,
)
FILLER = {"a", "an", "and", "motivated", "talented", "passionate", "skilled", "experienced", "driven", "dynamic"}
MAX_LEN = 80


def _clean(line: str) -> str:
    line = NUMBERING.sub("", line.strip())
    line = line.strip(" \t*_#:-–—|")
    return re.sub(r"\s+", " ", line)


def _short(text: str) -> str:
    return text if len(text) <= MAX_LEN else text[: MAX_LEN - 1].rstrip() + "…"


def _role_phrase(text: str) -> str | None:
    """'motivated and detail-oriented Full Stack Developer' -> 'Full Stack Developer'."""
    words = text.split()
    ends = [index for index, word in enumerate(words) if ROLE_WORDS.fullmatch(word.strip(",.()"))]
    if not ends:
        return None
    end = ends[-1]
    start = end
    # Walk back over the capitalised words that belong to the title ("Full Stack Developer").
    while start > 0 and words[start - 1][:1].isupper():
        start -= 1
    if start == end:  # all lowercase ("a senior backend engineer"): keep up to two words before it
        start = max(0, end - 2)
        while start < end and words[start].lower() in FILLER:
            start += 1
    phrase = " ".join(words[start : end + 1]).strip(",.()")
    return phrase[:1].upper() + phrase[1:]


def job_title_from_description(job_description: str) -> str:
    lines = [_clean(line) for line in (job_description or "").splitlines()]
    lines = [line for line in lines if line][:30]
    if not lines:
        return "Job description"

    for line in lines:
        for pattern in (LABELLED, JD_PREFIX):
            match = pattern.match(line)
            if match and _clean(match.group(1)):
                return _short(_clean(match.group(1)))

    for line in lines:
        if len(line) <= MAX_LEN and len(line.split()) <= 10 and ROLE_WORDS.search(line) and not NOT_A_TITLE.match(line) and not line.endswith("."):
            return _short(line)

    for line in lines:
        match = HIRING.search(line)
        role = _role_phrase(match.group(1)) if match else None
        if role:
            return _short(role)

    first = next((line for line in lines if not NOT_A_TITLE.match(line)), lines[0])
    return _short(first)
