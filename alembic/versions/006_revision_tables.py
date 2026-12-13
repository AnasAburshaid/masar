"""Create revision schedule, review record, and flashcard tables.

Revision ID: 006
Revises: 005
Create Date: 2026-12-13 19:30:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = "006"
down_revision: Union[str, None] = "005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "revision_schedules",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("journey_id", sa.Integer(), nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=True),
        sa.Column("section_id", sa.Integer(), nullable=True),
        sa.Column("next_review_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("state", sa.String(length=20), nullable=False, server_default="new"),
        sa.Column("interval_days", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("ease_factor", sa.Float(), nullable=False, server_default="2.5"),
        sa.Column("repetitions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("lapses", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["journey_id"], ["journeys.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["section_id"], ["sections.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "topic_id", name="uq_revision_schedules_user_topic"),
        sa.UniqueConstraint("user_id", "section_id", name="uq_revision_schedules_user_section"),
        sa.CheckConstraint(
            "(topic_id IS NOT NULL AND section_id IS NULL) "
            "OR (topic_id IS NULL AND section_id IS NOT NULL)",
            name="ck_revision_schedules_single_target",
        ),
    )
    for column in ("user_id", "journey_id", "topic_id", "section_id", "next_review_at"):
        op.create_index(
            f"ix_revision_schedules_{column}", "revision_schedules", [column], unique=False
        )

    op.create_table(
        "review_records",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("schedule_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("outcome", sa.String(length=20), nullable=False),
        sa.Column("scheduled_for", sa.DateTime(timezone=True), nullable=False),
        sa.Column("previous_state", sa.String(length=20), nullable=False),
        sa.Column("new_state", sa.String(length=20), nullable=False),
        sa.Column("previous_interval_days", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("new_interval_days", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("score_percentage", sa.Float(), nullable=True),
        sa.Column("assessment_attempt_id", sa.Integer(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["schedule_id"], ["revision_schedules.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(
            ["assessment_attempt_id"], ["assessment_attempts.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    for column in ("schedule_id", "user_id", "assessment_attempt_id"):
        op.create_index(f"ix_review_records_{column}", "review_records", [column], unique=False)

    op.create_table(
        "flashcards",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("schedule_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=True),
        sa.Column("front", sa.String(length=1000), nullable=False),
        sa.Column("back", sa.String(length=2000), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["schedule_id"], ["revision_schedules.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    for column in ("schedule_id", "user_id", "topic_id"):
        op.create_index(f"ix_flashcards_{column}", "flashcards", [column], unique=False)


def downgrade() -> None:
    for column in ("topic_id", "user_id", "schedule_id"):
        op.drop_index(f"ix_flashcards_{column}", table_name="flashcards")
    op.drop_table("flashcards")

    for column in ("assessment_attempt_id", "user_id", "schedule_id"):
        op.drop_index(f"ix_review_records_{column}", table_name="review_records")
    op.drop_table("review_records")

    for column in ("next_review_at", "section_id", "topic_id", "journey_id", "user_id"):
        op.drop_index(f"ix_revision_schedules_{column}", table_name="revision_schedules")
    op.drop_table("revision_schedules")
