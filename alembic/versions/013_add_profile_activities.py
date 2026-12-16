"""Create profile_activities table for tracking significant Knowledge Profile history.

Revision ID: 013
Revises: 012
Create Date: 2026-12-16 22:15:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "013"
down_revision: str | None = "012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create profile_activities table if absent."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "profile_activities" in set(inspector.get_table_names()):
        return

    op.create_table(
        "profile_activities",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("event_type", sa.String(length=50), nullable=False),
        sa.Column("description", sa.String(length=500), nullable=False),
        sa.Column("category", sa.String(length=50), nullable=True),
        sa.Column("item_id", sa.Integer(), nullable=True),
        sa.Column("document_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_profile_activities_user_id",
        "profile_activities",
        ["user_id"],
        unique=False,
    )
    op.create_index(
        "ix_profile_activities_event_type",
        "profile_activities",
        ["event_type"],
        unique=False,
    )


def downgrade() -> None:
    """Drop profile_activities table if present."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "profile_activities" not in set(inspector.get_table_names()):
        return
    op.drop_index("ix_profile_activities_event_type", table_name="profile_activities")
    op.drop_index("ix_profile_activities_user_id", table_name="profile_activities")
    op.drop_table("profile_activities")
