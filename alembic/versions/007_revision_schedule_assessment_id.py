"""Add optional revision_assessment_id column to revision_schedules table.

Revision ID: 007
Revises: 006
Create Date: 2026-12-14 03:15:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "007"
down_revision: Union[str, None] = "006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("revision_schedules") as batch_op:
        batch_op.add_column(sa.Column("revision_assessment_id", sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            "fk_revision_schedules_revision_assessment_id_assessments",
            "assessments",
            ["revision_assessment_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(
            "ix_revision_schedules_revision_assessment_id",
            ["revision_assessment_id"],
            unique=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("revision_schedules") as batch_op:
        batch_op.drop_index("ix_revision_schedules_revision_assessment_id")
        batch_op.drop_constraint(
            "fk_revision_schedules_revision_assessment_id_assessments", type_="foreignkey"
        )
        batch_op.drop_column("revision_assessment_id")
