"""Tiny helpers that create valid rows with sensible defaults.

Tests then only spell out the fields they actually care about:
    user = make_user(db_session, email="a@example.com")
"""

import hashlib
import itertools
from datetime import date

from sqlalchemy.orm import Session

from app.models import Company, JobApplication, Resume, User
from app.models.enums import ApplicationStatus

_counter = itertools.count(1)


def make_user(db: Session, **overrides) -> User:
    number = next(_counter)
    data = {
        "email": f"user{number}@example.com",
        "full_name": f"Test User {number}",
        "password_hash": "not-a-real-hash",
    } | overrides
    user = User(**data)
    db.add(user)
    db.flush()  # send the INSERT now so user.id and defaults are available
    return user


def make_company(db: Session, user: User, **overrides) -> Company:
    company = Company(user_id=user.id, **({"name": f"Company {next(_counter)}"} | overrides))
    db.add(company)
    db.flush()
    return company


def make_application(db: Session, user: User, company: Company | None = None, **overrides) -> JobApplication:
    company = company or make_company(db, user)
    data = {
        "job_title": "Software Engineer",
        "status": ApplicationStatus.APPLIED,
        "applied_on": date(2026, 11, 20),
    } | overrides
    application = JobApplication(user_id=user.id, company_id=company.id, **data)
    db.add(application)
    db.flush()
    return application


def make_resume(db: Session, user: User, **overrides) -> Resume:
    content = overrides.pop("file_data", b"%PDF-1.7 fake test bytes")
    data = {
        "title": "My resume",
        "original_filename": "resume.pdf",
        "file_size_bytes": len(content),
        "page_count": 1,
        "sha256": hashlib.sha256(content).hexdigest(),
        "file_data": content,
        "extracted_text": "Python FastAPI React developer",
    } | overrides
    resume = Resume(user_id=user.id, **data)
    db.add(resume)
    db.flush()
    return resume
