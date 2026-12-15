"""Enrich journeys, sections, and topics tables with roadmap metadata.

Revision ID: 009
Revises: 008
Create Date: 2026-12-15 19:35:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "009"
down_revision: Union[str, None] = "008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("journeys") as batch_op:
        batch_op.add_column(
            sa.Column("goals_json", sa.Text(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column("expected_outcomes_json", sa.Text(), nullable=False, server_default="[]")
        )
        batch_op.add_column(
            sa.Column(
                "estimated_duration", sa.String(length=150), nullable=False, server_default=""
            )
        )
        batch_op.add_column(
            sa.Column(
                "weekly_study_schedule", sa.String(length=500), nullable=False, server_default=""
            )
        )
        batch_op.add_column(
            sa.Column("target_skills_json", sa.Text(), nullable=False, server_default="[]")
        )

    with op.batch_alter_table("sections") as batch_op:
        batch_op.add_column(
            sa.Column("order_index", sa.Integer(), nullable=False, server_default="0")
        )
        batch_op.add_column(
            sa.Column("duration", sa.String(length=150), nullable=False, server_default="")
        )
        batch_op.add_column(
            sa.Column("why_it_matters", sa.Text(), nullable=False, server_default="")
        )
        batch_op.add_column(
            sa.Column(
                "learning_objectives_json", sa.Text(), nullable=False, server_default="[]"
            )
        )
        batch_op.add_column(
            sa.Column(
                "recommended_priorities_json", sa.Text(), nullable=False, server_default="[]"
            )
        )

    with op.batch_alter_table("topics") as batch_op:
        batch_op.add_column(
            sa.Column("item_type", sa.String(length=30), nullable=False, server_default="topic")
        )
        batch_op.add_column(
            sa.Column("order_index", sa.Integer(), nullable=False, server_default="0")
        )
        batch_op.add_column(
            sa.Column("description", sa.Text(), nullable=False, server_default="")
        )
        batch_op.add_column(
            sa.Column("project_details_json", sa.Text(), nullable=True)
        )


def downgrade() -> None:
    with op.batch_alter_table("topics") as batch_op:
        batch_op.drop_column("project_details_json")
        batch_op.drop_column("description")
        batch_op.drop_column("order_index")
        batch_op.drop_column("item_type")

    with op.batch_alter_table("sections") as batch_op:
        batch_op.drop_column("recommended_priorities_json")
        batch_op.drop_column("learning_objectives_json")
        batch_op.drop_column("why_it_matters")
        batch_op.drop_column("duration")
        batch_op.drop_column("order_index")

    with op.batch_alter_table("journeys") as batch_op:
        batch_op.drop_column("target_skills_json")
        batch_op.drop_column("weekly_study_schedule")
        batch_op.drop_column("estimated_duration")
        batch_op.drop_column("expected_outcomes_json")
        batch_op.drop_column("goals_json")
