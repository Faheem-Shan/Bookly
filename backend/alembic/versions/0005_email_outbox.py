"""Email outbox table (emails are queued, sent, and retried on failure).

Creates email_outbox with an index on (status, next_attempt_at) for the retry loop. Bodies are
emptied once an email is sent or given up on; finished rows are deleted after 30 days. New table
only, no change to existing data. Reversible: the downgrade drops the table (losing the queue).

Revision ID: 0005_email_outbox
Revises: 0004_rate_limit_hits
"""
from alembic import op
import sqlalchemy as sa


revision = "0005_email_outbox"
down_revision = "0004_rate_limit_hits"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "email_outbox",
        sa.Column("id", sa.BigInteger(), nullable=False),
        sa.Column("to_address", sa.String(length=254), nullable=False),
        sa.Column("subject", sa.String(length=255), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("html_body", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=10), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_error", sa.String(length=500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_email_outbox_status_next_attempt_at", "email_outbox", ["status", "next_attempt_at"])


def downgrade():
    op.drop_index("ix_email_outbox_status_next_attempt_at", table_name="email_outbox")
    op.drop_table("email_outbox")
