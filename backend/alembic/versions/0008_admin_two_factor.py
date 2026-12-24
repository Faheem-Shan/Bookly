"""Two-factor login fields on accounts_profile (required for admins).

Adds totp_secret, totp_pending_secret, totp_enabled (not null, default false), totp_last_step and
recovery_codes. New columns only; existing rows get totp_enabled = false and nulls, so admins are
asked to set up 2FA at their next login. Reversible: the downgrade drops the columns (every admin
would then need to set up 2FA again).

Revision ID: 0008_admin_two_factor
Revises: 0007_product_price_checks
"""
from alembic import op
import sqlalchemy as sa


revision = "0008_admin_two_factor"
down_revision = "0007_product_price_checks"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("accounts_profile", sa.Column("totp_secret", sa.String(length=64), nullable=True))
    op.add_column("accounts_profile", sa.Column("totp_pending_secret", sa.String(length=64), nullable=True))
    op.add_column("accounts_profile", sa.Column("totp_enabled", sa.Boolean(), server_default="false", nullable=False))
    op.add_column("accounts_profile", sa.Column("totp_last_step", sa.BigInteger(), nullable=True))
    op.add_column("accounts_profile", sa.Column("recovery_codes", sa.Text(), nullable=True))


def downgrade():
    for column in ("recovery_codes", "totp_last_step", "totp_enabled", "totp_pending_secret", "totp_secret"):
        op.drop_column("accounts_profile", column)
