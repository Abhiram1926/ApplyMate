"""Database model tests: prove the constraints in PostgreSQL really protect the data."""

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.models import ChatMessage, ChatSession, Company, Interview, JobApplication
from app.models.enums import ApplicationStatus, ChatRole
from tests.factories import make_application, make_company, make_resume, make_user


def test_user_gets_uuid_and_timezone_aware_timestamps(db_session):
    user = make_user(db_session)
    db_session.refresh(user)  # reload server-generated values (created_at)
    assert user.id is not None
    assert user.created_at.tzinfo is not None


def test_email_must_be_unique(db_session):
    make_user(db_session, email="same@example.com")
    with pytest.raises(IntegrityError):
        make_user(db_session, email="same@example.com")


def test_application_links_to_company_and_default_status(db_session):
    user = make_user(db_session)
    company = make_company(db_session, user, name="Acme")
    application = JobApplication(user_id=user.id, company_id=company.id, job_title="Dev")
    db_session.add(application)
    db_session.flush()
    db_session.refresh(application)

    assert application.status == ApplicationStatus.APPLIED
    assert application.company.name == "Acme"
    assert company.applications == [application]


def test_company_names_are_unique_per_user_case_insensitive(db_session):
    alice = make_user(db_session)
    bob = make_user(db_session)
    make_company(db_session, alice, name="Acme")
    make_company(db_session, bob, name="Acme")  # a different user may use the same name

    with pytest.raises(IntegrityError):
        make_company(db_session, alice, name="ACME")


def test_database_rejects_invalid_status(db_session):
    application = make_application(db_session, make_user(db_session))
    with pytest.raises(IntegrityError):
        # Raw SQL bypasses Python validation, so this proves the CHECK constraint itself works.
        db_session.execute(
            text("UPDATE job_applications SET status = 'hired!!' WHERE id = :id"), {"id": application.id}
        )


def test_only_one_default_resume_per_user(db_session):
    user = make_user(db_session)
    make_resume(db_session, user, is_default=True)
    make_resume(db_session, user, is_default=False)  # non-default versions are fine
    with pytest.raises(IntegrityError):
        make_resume(db_session, user, is_default=True)


def test_cannot_delete_company_that_has_applications(db_session):
    user = make_user(db_session)
    company = make_company(db_session, user)
    make_application(db_session, user, company)
    with pytest.raises(IntegrityError):
        db_session.execute(text("DELETE FROM companies WHERE id = :id"), {"id": company.id})


def test_deleting_user_cascades_to_owned_rows(db_session):
    user = make_user(db_session)
    application = make_application(db_session, user)
    db_session.add(
        Interview(
            user_id=user.id,
            application_id=application.id,
            round_name="Technical",
            scheduled_at=func.now(),
        )
    )
    session = ChatSession(user_id=user.id, title="Help")
    session.messages.append(ChatMessage(role=ChatRole.USER, content="Hi"))
    db_session.add(session)
    db_session.flush()

    db_session.execute(text("DELETE FROM users WHERE id = :id"), {"id": user.id})

    for model in (Company, JobApplication, Interview, ChatSession, ChatMessage):
        assert db_session.scalar(select(func.count()).select_from(model)) == 0, model.__name__


def test_resume_file_bytes_are_deferred(db_session):
    user = make_user(db_session)
    resume = make_resume(db_session, user)
    db_session.expunge_all()  # forget loaded objects, like a fresh request

    loaded = db_session.scalars(select(type(resume))).one()
    assert "file_data" not in loaded.__dict__  # not loaded yet
    assert loaded.file_data.startswith(b"%PDF")  # loaded on first access
