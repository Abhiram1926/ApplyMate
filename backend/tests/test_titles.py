"""Readable titles from pasted job descriptions."""

from app.services.ai.titles import job_title_from_description as title


def test_labelled_titles_win():
    assert title("1. About the Company\nWe build things.\nJob Title: Full Stack Developer\n...") == "Full Stack Developer"
    assert title("Job Description – Full Stack Developer (MERN Stack)\nAbout us") == "Full Stack Developer (MERN Stack)"
    assert title("Position - Backend Engineer\n") == "Backend Engineer"


def test_a_short_role_line_is_found_after_company_blurb():
    jd = "1. About the Company\nAcme builds cloud tools for small teams.\n2. Role\nSenior Frontend Developer\nResponsibilities: ..."
    assert title(jd) == "Senior Frontend Developer"


def test_fallbacks_are_clean():
    assert title("") == "Job description"
    assert title("## Exciting opportunity at Acme!\nMore text") == "Exciting opportunity at Acme!"
    assert len(title("x" * 300)) == 80


def test_role_from_a_hiring_sentence_and_typos():
    jd = "1. About the Company\nWe build software.\n2. About the Role\nWe are looking for a motivated and detail-oriented Full Stack Developer to join our team.\n3. Roles and Responsibilities"
    assert title(jd) == "Full Stack Developer"
    assert title("About us\nWe are hiring a senior backend engineer with Go experience.") == "Senior backend engineer"
    assert title("ob Title: Full Stack Developer") == "Full Stack Developer"
