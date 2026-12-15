"""Create learning_objectives and project_requirements tables.

Revision ID: 010
Revises: 009
Create Date: 2026-12-15 19:30:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "010"
down_revision: str | None = "009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create learning_objectives and project_requirements tables."""
    op.create_table(
        "learning_objectives",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=False),
        sa.Column("description", sa.String(length=1000), nullable=False),
        sa.Column("is_completed", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("order_index", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_learning_objectives_topic_id",
        "learning_objectives",
        ["topic_id"],
        unique=False,
    )

    op.create_table(
        "project_requirements",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=False),
        sa.Column("description", sa.String(length=1000), nullable=False),
        sa.Column(
            "requirement_type",
            sa.String(length=30),
            server_default="requirement",
            nullable=False,
        ),
        sa.Column("is_completed", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("order_index", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_project_requirements_topic_id",
        "project_requirements",
        ["topic_id"],
        unique=False,
    )


def downgrade() -> None:
    """Drop learning_objectives and project_requirements tables."""
    op.drop_index("ix_project_requirements_topic_id", table_name="project_requirements")
    op.drop_table("project_requirements")
    op.drop_index("ix_learning_objectives_topic_id", table_name="learning_objectives")
    op.drop_table("learning_objectives")
