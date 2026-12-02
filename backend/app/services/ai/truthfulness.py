"""Truthfulness checks: the AI's output is verified against the resume BEFORE anyone sees it.

ApplyMate's rule: if a skill or experience is not in the resume, the candidate does not
have it. Prompts ask the model to follow that rule, but a prompt is a request, not a
guarantee. These checks enforce it in plain code (no AI involved):

  - "found in resume" claims are re-checked against the resume text, both ways,
  - suggestions that mention a skill the resume doesn't show are removed,
  - rewritten resume bullets must come from the real resume and may not add new
    skills, tools or numbers,
  - interview questions must quote a line that really is in the job description.

Every correction is reported back to the user, so the process stays transparent.

Matching is deliberately simple and explainable: words are normalised (case, punctuation,
plurals, a few common aliases like JS/JavaScript, Postgres/PostgreSQL), and a term counts as
"mentioned" when all of its meaningful words appear in the text.
"""

import re
from dataclasses import dataclass

# Words that describe a skill rather than name it: "AWS basics" is about "aws".
GENERIC_WORDS = {
    "a", "an", "and", "or", "the", "of", "in", "on", "with", "for", "to", "using", "via", "etc",
    "basic", "basics", "fundamental", "fundamentals", "advanced", "intermediate", "beginner",
    "knowledge", "understanding", "experience", "experienced", "skills", "skill", "proficiency",
    "proficient", "familiarity", "familiar", "strong", "solid", "good", "excellent", "working",
    "hands", "ability", "concepts", "concept", "principles", "development", "developer",
    "engineering", "programming", "tools", "tool", "framework", "frameworks", "library",
    "libraries", "integration", "integrations", "practices", "best", "years", "year", "plus",
    "js", "based", "related", "level", "modern", "technologies", "technology",
}

# One spelling per group is enough; every member counts as the same word.
ALIAS_GROUPS = [
    {"javascript", "js", "ecmascript"},
    {"typescript", "ts"},
    {"postgresql", "postgres", "psql"},
    {"kubernetes", "k8s"},
    {"golang", "go"},
    {"react", "reactjs"},
    {"node", "nodejs"},
    {"next", "nextjs"},
    {"vue", "vuejs"},
    {"express", "expressjs"},
    {"mongodb", "mongo"},
    {"restful", "rest"},
    {"cicd", "ci"},
]
ALIASES = {word: group for group in ALIAS_GROUPS for word in group}

TOKEN = re.compile(r"[a-z0-9+#]+")
NUMBER = re.compile(r"(?<![\w\[])\d+(?:[.,]\d+)?\+?%?")
RAW_TOKEN = re.compile(r"[A-Za-z][A-Za-z0-9+#./-]*[A-Za-z0-9+#]|[A-Za-z]")


def normalize(text: str) -> str:
    """'Node.js, CI/CD & REST APIs' -> 'node js ci cd rest apis'"""
    return " ".join(TOKEN.findall((text or "").lower().replace("ci/cd", "cicd")))


def word_variants(word: str) -> set[str]:
    variants = {word}
    if len(word) > 3 and word.endswith("s"):
        variants.add(word[:-1])
    else:
        variants.add(word + "s")
    if word.endswith("js") and len(word) > 4:
        variants.add(word[:-2])
    for variant in list(variants):
        variants |= ALIASES.get(variant, set())
    return variants


def core_words(term: str) -> list[str]:
    words = normalize(term).split()
    core = [word for word in words if word not in GENERIC_WORDS and not word.isdigit()]
    return core or words


@dataclass
class Evidence:
    """A text prepared for fast checks: its normalised form and its set of words."""

    normalized: str
    words: set[str]

    @classmethod
    def of(cls, text: str) -> "Evidence":
        normalized = normalize(text)
        words = set(normalized.split())
        # "nodejs" in a resume should also count as "node" (and the reverse via word_variants)
        words |= {word[:-2] for word in words if word.endswith("js") and len(word) > 4}
        return cls(normalized=normalized, words=words)

    def has_word(self, word: str) -> bool:
        return bool(word_variants(word) & self.words)

    def mentions(self, term: str) -> bool:
        """True when every meaningful word of `term` appears in the text."""
        words = core_words(term)
        return bool(words) and all(self.has_word(word) for word in words)

    def contains_quote(self, quote: str, threshold: float = 0.8) -> bool:
        """Is `quote` (nearly) copied from this text? Exact substring, or most of its words present."""
        normalized = normalize(quote)
        if not normalized:
            return False
        if normalized in self.normalized:
            return True
        words = [word for word in normalized.split() if len(word) > 2]
        return bool(words) and sum(self.has_word(word) for word in words) / len(words) >= threshold


def first_mentioned(terms: list[str], text: str) -> str | None:
    evidence = Evidence.of(text)
    return next((term for term in terms if evidence.mentions(term)), None)


def new_technical_terms(new_text: str, resume: Evidence, job: Evidence) -> list[str]:
    """Names (Docker, AWS, TypeScript...) that appear in `new_text` and the job description
    but NOT in the resume: the typical way a "tailored" resume invents skills."""
    found = []
    for index, raw in enumerate(RAW_TOKEN.findall(new_text or "")):
        technical = any(char.isupper() for char in raw[1:]) or any(char in raw for char in "+#./") or (index > 0 and raw[0].isupper())
        if not technical:
            continue
        words = normalize(raw).split()
        if any(word in job.words and not resume.has_word(word) and word not in GENERIC_WORDS for word in words):
            found.append(raw)
    return list(dict.fromkeys(found))


def new_numbers(new_text: str, resume_text: str) -> list[str]:
    """Numbers or percentages that don't exist in the resume ("improved speed by 40%").
    Placeholders like [X%] are fine: the candidate fills them in with real figures."""
    existing = set(NUMBER.findall(resume_text or ""))
    return [number for number in dict.fromkeys(NUMBER.findall(new_text or "")) if number not in existing]


# ---------- resume analysis ----------


def verify_resume_analysis(data, resume_text: str) -> dict:
    """Corrects `data` (ResumeAnalysisAI) in place and returns a report of what changed."""
    resume = Evidence.of(resume_text)
    corrections: list[dict] = []
    removed: list[dict] = []

    for item in data.keywords:
        shown = resume.mentions(item.keyword) or (bool(item.evidence) and resume.contains_quote(item.evidence))
        if item.found_in_resume and not shown:
            item.found_in_resume, item.evidence = False, ""
            corrections.append({"item": item.keyword, "change": "Marked as NOT in your resume: your resume text doesn't mention it."})
        elif not item.found_in_resume and resume.mentions(item.keyword):
            item.found_in_resume = True
            item.evidence = item.evidence or "Mentioned in your resume."
            corrections.append({"item": item.keyword, "change": "Marked as in your resume: your resume mentions it."})

    matching, missing = [], []
    for skill in data.matching_skills:
        if resume.mentions(skill):
            matching.append(skill)
        else:
            missing.append(skill)
            corrections.append({"item": skill, "change": "Moved to missing skills: it isn't in your resume."})
    for skill in data.missing_skills:
        if resume.mentions(skill):
            matching.append(skill)
            corrections.append({"item": skill, "change": "Moved to matching skills: your resume mentions it."})
        else:
            missing.append(skill)
    data.matching_skills = list(dict.fromkeys(matching))
    data.missing_skills = list(dict.fromkeys(missing + [item.keyword for item in data.keywords if not item.found_in_resume and item.keyword not in missing]))

    # Improvements may only work with what the resume already shows.
    unknown = data.missing_skills
    kept = []
    for suggestion in data.improvement_suggestions:
        skill = first_mentioned(unknown, suggestion)
        if skill:
            removed.append({"item": suggestion, "reason": f"It refers to {skill}, which isn't on your resume. It's listed under skills to learn instead."})
        else:
            kept.append(suggestion)
    data.improvement_suggestions = kept

    projects = []
    for project in data.project_relevance:
        if resume.mentions(project.project):
            projects.append(project)
        else:
            removed.append({"item": project.project, "reason": "This project isn't in your resume."})
    data.project_relevance = projects

    # Anything not on the resume is something to LEARN, never something to add.
    data.recommended_topics = list(dict.fromkeys(data.recommended_topics + data.missing_skills))
    return report(corrections, removed)


def verify_job_match(data, resume_text: str) -> dict:
    """Removes improvements that talk about requirements the resume doesn't show."""
    unknown = [req.requirement for req in data.requirements if req.status == "missing"]
    removed, kept = [], []
    for suggestion in data.improvements:
        requirement = first_mentioned(unknown, suggestion)
        if requirement:
            removed.append({"item": suggestion, "reason": f"It refers to \"{requirement}\", which your resume doesn't show."})
        else:
            kept.append(suggestion)
    data.improvements = kept
    return report([], removed)


# ---------- resume optimization ----------


def verify_optimization(data, resume_text: str, job_description: str) -> dict:
    resume, job = Evidence.of(resume_text), Evidence.of(job_description)
    removed: list[dict] = []

    missing = [skill for skill in data.missing_skills if not resume.mentions(skill)]
    data.missing_skills = missing

    def problem(text: str) -> str | None:
        skill = first_mentioned(missing, text)
        if skill:
            return f"It adds {skill}, which isn't on your resume."
        terms = new_technical_terms(text, resume, job)
        if terms:
            return f"It adds {', '.join(terms)}, which isn't on your resume."
        numbers = new_numbers(text, resume_text)
        if numbers:
            return f"It adds the number {', '.join(numbers)}, which isn't on your resume. Use a placeholder like [X%] and fill in your real figure."
        return None

    bullets = []
    for bullet in data.bullets:
        if not resume.contains_quote(bullet.original):
            removed.append({"item": bullet.improved, "reason": "Its 'original' text isn't in your resume."})
        elif reason := problem(bullet.improved):
            removed.append({"item": bullet.improved, "reason": reason})
        else:
            bullets.append(bullet)
    data.bullets = bullets

    highlighted = []
    for skill in data.skills_to_highlight:
        if resume.mentions(skill):
            highlighted.append(skill)
        else:
            removed.append({"item": skill, "reason": "This skill isn't on your resume, so it can't be highlighted."})
    data.skills_to_highlight = highlighted

    sentences = [sentence.strip() for sentence in re.split(r"(?<=[.!?])\s+", data.summary or "") if sentence.strip()]
    kept_sentences = []
    for sentence in sentences:
        if reason := problem(sentence):
            removed.append({"item": sentence, "reason": reason})
        else:
            kept_sentences.append(sentence)
    data.summary = " ".join(kept_sentences)

    tips = []
    for tip in data.tips:
        skill = first_mentioned(missing, tip)
        if skill:
            removed.append({"item": tip, "reason": f"It refers to {skill}, which isn't on your resume."})
        else:
            tips.append(tip)
    data.tips = tips
    return report([], removed)


# ---------- interview questions ----------


def verify_questions(questions: list, job_description: str | None, resume_text: str | None) -> tuple[list[dict], dict]:
    """Keeps questions traceable to the job description and marks topics the resume doesn't show."""
    job = Evidence.of(job_description) if job_description else None
    resume = Evidence.of(resume_text) if resume_text else None
    kept, removed = [], []
    for question in questions:
        item = question.model_dump()
        if job is not None and not job.contains_quote(question.jd_reference):
            removed.append({"item": question.question, "reason": "Its job-description reference isn't in the job description."})
            continue
        item["in_resume"] = resume.mentions(question.topic) if resume is not None and question.topic else None
        kept.append(item)
    return kept, report([], removed)


def report(corrections: list[dict], removed: list[dict]) -> dict:
    return {
        "corrections": corrections,
        "removed": removed,
        "rule": "Only skills and experience shown in your resume are treated as yours. Everything else is a skill to learn.",
    }
