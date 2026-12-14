"""Create revision_sessions and notifications tables.

Revision ID: 008
Revises: 007
Create Date: 2026-12-14 03:20:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "008"
down_revision: Union[str, None] = "007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "revision_sessions",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("schedule_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=30), nullable=False, server_default="in_progress"),
        sa.Column("flashcard_ratings_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("assessment_attempt_id", sa.Integer(), nullable=True),
        sa.Column("final_outcome", sa.String(length=20), nullable=True),
        sa.Column("score_percentage", sa.Float(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["schedule_id"], ["revision_schedules.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["assessment_attempt_id"], ["assessment_attempts.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    for column in ("schedule_id", "user_id", "assessment_attempt_id"):
        op.create_index(f"ix_revision_sessions_{column}", "revision_sessions", [column], unique=False)

    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column(
            "notification_type", sa.String(length=50), nullable=False, server_default="revision_due"
        ),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("message", sa.String(length=1000), nullable=False),
        sa.Column("schedule_id", sa.Integer(), nullable=True),
        sa.Column("target_type", sa.String(length=20), nullable=True),
        sa.Column("target_id", sa.Integer(), nullable=True),
        sa.Column("due_cycle_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["schedule_id"], ["revision_schedules.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "user_id",
            "schedule_id",
            "due_cycle_at",
            name="uq_notifications_user_schedule_cycle",
        ),
    )
    for column in ("user_id", "schedule_id", "due_cycle_at", "is_read"):
        op.create_index(f"ix_notifications_{column}", "notifications", [column], unique=False)


def downgrade() -> None:
    for column in ("is_read", "due_cycle_at", "schedule_id", "user_id"):
        op.drop_index(f"ix_notifications_{column}", table_name="notifications")
    op.drop_table("notifications")

    for column in ("assessment_attempt_id", "user_id", "schedule_id"):
        op.drop_index(f"ix_revision_sessions_{column}", table_name="revision_sessions")
    op.drop_table("revision_sessions")
