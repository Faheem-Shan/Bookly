"""Book language (English, Malayalam, Hindi, Tamil), so categories can be genres.

Adds products_product.language (not null, default 'English'). Existing books whose category is
named after a language get that language; every other book (for example Comic) gets English and
can be changed in the admin panel. Only the new column is written; no other data changes.
Reversible: the downgrade drops the column.

Revision ID: 0006_book_language
Revises: 0005_email_outbox
"""
from alembic import op
import sqlalchemy as sa


revision = "0006_book_language"
down_revision = "0005_email_outbox"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("products_product", sa.Column("language", sa.String(length=20), server_default="English", nullable=False))
    op.execute("""
        UPDATE products_product AS p
        SET language = INITCAP(c.name)
        FROM products_category AS c
        WHERE p.category_id = c.id AND LOWER(c.name) IN ('english', 'malayalam', 'hindi', 'tamil')
    """)


def downgrade():
    op.drop_column("products_product", "language")
