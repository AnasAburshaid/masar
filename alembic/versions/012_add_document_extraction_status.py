"""Add profile extraction tracking columns to documents table.

Revision ID: 012
Revises: 011
Create Date: 2026-12-16 21:55:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "012"
down_revision: str | None = "011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create documents table if absent or add extraction tracking columns."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "documents" not in tables:
        op.create_table(
            "documents",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("filename", sa.String(length=255), nullable=False),
            sa.Column("file_type", sa.String(length=20), nullable=False),
            sa.Column("file_size_bytes", sa.Integer(), nullable=False),
            sa.Column("extracted_text", sa.Text(), nullable=False),
            sa.Column("summary", sa.Text(), nullable=True),
            sa.Column("extraction_status", sa.String(length=30), nullable=False, server_default="uploaded"),
            sa.Column("extraction_error", sa.Text(), nullable=True),
            sa.Column("last_extracted_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("extracted_item_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_documents_user_id", "documents", ["user_id"], unique=False)
        return

    existing_cols = {col["name"] for col in inspector.get_columns("documents")}
    with op.batch_alter_table("documents") as batch_op:
        if "extraction_status" not in existing_cols:
            batch_op.add_column(
                sa.Column("extraction_status", sa.String(length=30), nullable=False, server_default="uploaded")
            )
        if "extraction_error" not in existing_cols:
            batch_op.add_column(sa.Column("extraction_error", sa.Text(), nullable=True))
        if "last_extracted_at" not in existing_cols:
            batch_op.add_column(sa.Column("last_extracted_at", sa.DateTime(timezone=True), nullable=True))
        if "extracted_item_count" not in existing_cols:
            batch_op.add_column(
                sa.Column("extracted_item_count", sa.Integer(), nullable=False, server_default="0")
            )


def downgrade() -> None:
    """Remove extraction tracking columns from documents table."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "documents" not in set(inspector.get_table_names()):
        return
    existing_cols = {col["name"] for col in inspector.get_columns("documents")}
    with op.batch_alter_table("documents") as batch_op:
        for col in (
            "extracted_item_count",
            "last_extracted_at",
            "extraction_error",
            "extraction_status",
        ):
            if col in existing_cols:
                batch_op.drop_column(col)
