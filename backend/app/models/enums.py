"""Fixed sets of allowed values.

`StrEnum` members behave like strings: ApplicationStatus.APPLIED == "applied".
Stored in PostgreSQL as VARCHAR + a CHECK constraint (see `enum_column` below),
which is much easier to change in migrations than native PostgreSQL ENUM types.
"""

from enum import StrEnum

from sqlalchemy import Enum as SAEnum


class ApplicationStatus(StrEnum):
    WISHLIST = "wishlist"
    APPLIED = "applied"
    ASSESSMENT = "assessment"
    INTERVIEW = "interview"
    OFFER = "offer"
    REJECTED = "rejected"
    WITHDRAWN = "withdrawn"


class WorkMode(StrEnum):
    ONSITE = "onsite"
    REMOTE = "remote"
    HYBRID = "hybrid"


class InterviewStatus(StrEnum):
    SCHEDULED = "scheduled"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class InterviewMode(StrEnum):
    VIDEO = "video"
    PHONE = "phone"
    ONSITE = "onsite"


class AnalysisType(StrEnum):
    RESUME_ANALYSIS = "resume_analysis"
    JOB_MATCH = "job_match"
    INTERVIEW_QUESTIONS = "interview_questions"
    ANSWER_FEEDBACK = "answer_feedback"


class DocumentSourceType(StrEnum):
    RESUME = "resume"
    APPLICATION = "application"


class ChatRole(StrEnum):
    USER = "user"
    ASSISTANT = "assistant"


def enum_column(enum_class: type[StrEnum], name: str) -> SAEnum:
    """VARCHAR column + CHECK constraint, storing the enum's *values* ("applied"), not names ("APPLIED")."""
    return SAEnum(
        enum_class,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=32,
        values_callable=lambda members: [member.value for member in members],
        validate_strings=True,
    )
