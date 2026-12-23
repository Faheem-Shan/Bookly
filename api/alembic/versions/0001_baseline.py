"""Baseline: the schema as created by Django's migrations (no changes).

Every table already exists: Django created them (accounts 0001, products 0001-0005,
cart 0001, wishlist 0001, orders 0001-0002, token_blacklist). At the switch-over run
`alembic stamp 0001_baseline` on the production database; new migrations start after this.

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-23
"""

revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass
