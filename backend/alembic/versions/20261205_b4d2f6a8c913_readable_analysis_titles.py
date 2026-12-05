"""readable titles for analyses made from a pasted job description

Revision ID: b4d2f6a8c913
Revises: a7c3e9d41b20
Create Date: 2026-12-05

Data-only migration. Analyses created from a pasted job description used its first line
as the title ("1. About the Company"). Recompute those titles with the same helper new
analyses use. Rows linked to an application keep "<job title> @ <company>".
Downgrade is a no-op: the old titles carried no information we need back.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

from app.services.ai.titles import job_title_from_description

revision: str = "b4d2f6a8c913"
down_revision: Union[str, Sequence[str], None] = "a7c3e9d41b20"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ANALYSES = ("resume_analysis", "job_match", "resume_optimization")


def upgrade() -> None:
    bind = op.get_bind()
    table = sa.table(
        "ai_analyses",
        sa.column("id"),
        sa.column("analysis_type", sa.String),
        sa.column("application_id"),
        sa.column("title", sa.String),
        sa.column("job_description", sa.Text),
        sa.column("result", sa.JSON),
    )
    rows = bind.execute(
        sa.select(table.c.id, table.c.analysis_type, table.c.job_description, table.c.result).where(
            table.c.application_id.is_(None), table.c.job_description.is_not(None)
        )
    ).all()
    for row in rows:
        title = job_title_from_description(row.job_description)
        if row.analysis_type in ANALYSES:
            bind.execute(sa.update(table).where(table.c.id == row.id).values(title=title[:200]))
        elif row.analysis_type == "interview_questions" and (row.result or {}).get("kind") == "interview_prep":
            result = {**row.result, "role": title, "source_title": title}
            bind.execute(sa.update(table).where(table.c.id == row.id).values(title=f"Interview prep · {title}"[:200], result=result))


def downgrade() -> None:
    pass
