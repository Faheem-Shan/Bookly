"""Order refund fields (M05 refunds).

Adds two nullable columns to orders_order: razorpay_refund_id and refunded_at. Existing rows
keep NULL (not refunded). Reversible: the downgrade drops the two columns, losing only the
refund records written after this migration.

Revision ID: 0003_order_refund_fields
Revises: 0002_database_delete_rules
"""
from alembic import op
import sqlalchemy as sa


revision = "0003_order_refund_fields"
down_revision = "0002_database_delete_rules"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("orders_order", sa.Column("razorpay_refund_id", sa.String(length=100), nullable=True))
    op.add_column("orders_order", sa.Column("refunded_at", sa.DateTime(timezone=True), nullable=True))


def downgrade():
    op.drop_column("orders_order", "refunded_at")
    op.drop_column("orders_order", "razorpay_refund_id")
