"""resume_optimization analysis type

Revision ID: a7c3e9d41b20
Revises: f800e5974e20
Create Date: 2026-12-02

The enum is stored as VARCHAR + CHECK constraint (see enum_column), so a new value
means replacing the CHECK constraint. Alembic autogenerate can't detect that change,
so this migration is written by hand.
"""

from typing import Sequence, Union

from alembic import op

revision: str = "a7c3e9d41b20"
down_revision: Union[str, Sequence[str], None] = "f800e5974e20"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OLD = ("resume_analysis", "job_match", "interview_questions", "answer_feedback")
NEW = OLD + ("resume_optimization",)


def _check(values: tuple[str, ...]) -> str:
    return "analysis_type IN (" + ", ".join(f"'{value}'" for value in values) + ")"


def upgrade() -> None:
    op.drop_constraint(op.f("ck_ai_analyses_analysis_type"), "ai_analyses", type_="check")
    op.create_check_constraint(op.f("ck_ai_analyses_analysis_type"), "ai_analyses", _check(NEW))


def downgrade() -> None:
    op.execute("DELETE FROM ai_analyses WHERE analysis_type = 'resume_optimization'")
    op.drop_constraint(op.f("ck_ai_analyses_analysis_type"), "ai_analyses", type_="check")
    op.create_check_constraint(op.f("ck_ai_analyses_analysis_type"), "ai_analyses", _check(OLD))
