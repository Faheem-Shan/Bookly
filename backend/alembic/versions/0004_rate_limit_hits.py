"""Rate-limit hits table (shared rate limits across API processes).

Creates api_rate_limit_hit (id, key, hit_at) with indexes on key and hit_at. Rows live for
about a minute: each throttled request deletes the expired ones. New table only, no change
to existing data. Reversible: the downgrade drops the table (losing only current counters).

Revision ID: 0004_rate_limit_hits
Revises: 0003_order_refund_fields
"""
from alembic import op
import sqlalchemy as sa


revision = "0004_rate_limit_hits"
down_revision = "0003_order_refund_fields"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "api_rate_limit_hit",
        sa.Column("id", sa.BigInteger(), nullable=False),
        sa.Column("key", sa.String(length=200), nullable=False),
        sa.Column("hit_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_api_rate_limit_hit_hit_at", "api_rate_limit_hit", ["hit_at"])
    op.create_index("ix_api_rate_limit_hit_key", "api_rate_limit_hit", ["key"])


def downgrade():
    op.drop_index("ix_api_rate_limit_hit_key", table_name="api_rate_limit_hit")
    op.drop_index("ix_api_rate_limit_hit_hit_at", table_name="api_rate_limit_hit")
    op.drop_table("api_rate_limit_hit")
