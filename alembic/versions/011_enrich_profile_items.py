"""Create or enrich profile_items table with structured metadata columns.

Revision ID: 011
Revises: 010
Create Date: 2026-12-16 20:55:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "011"
down_revision: str | None = "010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create profile_items if absent or add structured metadata columns."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "users" in tables:
        user_cols = {col["name"] for col in inspector.get_columns("users")}
        if "bio" not in user_cols:
            with op.batch_alter_table("users") as batch_op:
                batch_op.add_column(
                    sa.Column("bio", sa.String(length=1000), nullable=False, server_default="")
                )

    if "profile_items" not in tables:
        op.create_table(
            "profile_items",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("category", sa.String(length=50), nullable=False),
            sa.Column("name", sa.String(length=200), nullable=False),
            sa.Column("level", sa.String(length=50), nullable=True),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("duration", sa.String(length=100), nullable=True),
            sa.Column("tools_used_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("organization", sa.String(length=200), nullable=True),
            sa.Column("role", sa.String(length=200), nullable=True),
            sa.Column("start_date", sa.String(length=60), nullable=True),
            sa.Column("end_date", sa.String(length=60), nullable=True),
            sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("highlights_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("status", sa.String(length=40), nullable=True),
            sa.Column("is_confirmed", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("source_type", sa.String(length=50), nullable=False, server_default="manual"),
            sa.Column("source_id", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_profile_items_user_id", "profile_items", ["user_id"], unique=False)
        op.create_index("ix_profile_items_category", "profile_items", ["category"], unique=False)
        return

    existing_cols = {col["name"] for col in inspector.get_columns("profile_items")}
    with op.batch_alter_table("profile_items") as batch_op:
        if "organization" not in existing_cols:
            batch_op.add_column(sa.Column("organization", sa.String(length=200), nullable=True))
        if "role" not in existing_cols:
            batch_op.add_column(sa.Column("role", sa.String(length=200), nullable=True))
        if "start_date" not in existing_cols:
            batch_op.add_column(sa.Column("start_date", sa.String(length=60), nullable=True))
        if "end_date" not in existing_cols:
            batch_op.add_column(sa.Column("end_date", sa.String(length=60), nullable=True))
        if "is_current" not in existing_cols:
            batch_op.add_column(
                sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.false())
            )
        if "highlights_json" not in existing_cols:
            batch_op.add_column(
                sa.Column("highlights_json", sa.Text(), nullable=False, server_default="[]")
            )
        if "status" not in existing_cols:
            batch_op.add_column(sa.Column("status", sa.String(length=40), nullable=True))


def downgrade() -> None:
    """Remove structured profile item metadata columns."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "profile_items" not in set(inspector.get_table_names()):
        return
    existing_cols = {col["name"] for col in inspector.get_columns("profile_items")}
    with op.batch_alter_table("profile_items") as batch_op:
        for col in (
            "status",
            "highlights_json",
            "is_current",
            "end_date",
            "start_date",
            "role",
            "organization",
        ):
            if col in existing_cols:
                batch_op.drop_column(col)
