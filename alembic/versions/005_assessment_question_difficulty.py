"""Add difficulty column to assessment_questions table.

Revision ID: 005
Revises: 004
Create Date: 2026-12-12 18:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "005"
down_revision: Union[str, None] = "004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("assessment_questions") as batch_op:
        batch_op.add_column(
            sa.Column(
                "difficulty",
                sa.String(length=20),
                nullable=False,
                server_default="medium",
            )
        )


def downgrade() -> None:
    with op.batch_alter_table("assessment_questions") as batch_op:
        batch_op.drop_column("difficulty")
