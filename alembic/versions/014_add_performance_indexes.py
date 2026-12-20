"""Add composite and secondary performance indexes across high-frequency queries.

Revision ID: 014
Revises: 013
Create Date: 2026-12-20 16:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "014"
down_revision: str | None = "013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


_INDEXES: list[tuple[str, str, list[str]]] = [
    ("ix_conversations_user_updated", "conversations", ["user_id", "updated_at"]),
    ("ix_conv_messages_conv_created", "conversation_messages", ["conversation_id", "created_at"]),
    ("ix_documents_user_created", "documents", ["user_id", "created_at"]),
    ("ix_profile_items_is_confirmed", "profile_items", ["is_confirmed"]),
    ("ix_profile_activities_user_created", "profile_activities", ["user_id", "created_at"]),
    ("ix_assessments_topic_user", "assessments", ["topic_id", "user_id"]),
    ("ix_assessment_attempts_assess_user", "assessment_attempts", ["assessment_id", "user_id"]),
    ("ix_revision_schedules_user_next", "revision_schedules", ["user_id", "next_review_at"]),
    ("ix_revision_sessions_sched_user_status", "revision_sessions", ["schedule_id", "user_id", "status"]),
    ("ix_notifications_user_read", "notifications", ["user_id", "is_read"]),
]


def upgrade() -> None:
    """Create composite and secondary performance indexes if absent."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    for index_name, table_name, columns in _INDEXES:
        if table_name not in existing_tables:
            continue
        existing_idx = {idx["name"] for idx in inspector.get_indexes(table_name)}
        if index_name not in existing_idx:
            op.create_index(index_name, table_name, columns, unique=False)


def downgrade() -> None:
    """Drop performance indexes."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    for index_name, table_name, _ in reversed(_INDEXES):
        if table_name not in existing_tables:
            continue
        existing_idx = {idx["name"] for idx in inspector.get_indexes(table_name)}
        if index_name in existing_idx:
            op.drop_index(index_name, table_name=table_name)
