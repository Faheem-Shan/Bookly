"""Database checks on book prices and stock.

Adds three CHECK constraints to products_product: price > 0; offer_price empty or between 0 and
price; stock >= 0. The API already refuses these values; the database now refuses them too.
Existing rows were checked first (none break the rules). No data changes. Reversible: the
downgrade drops the constraints.

Revision ID: 0007_product_price_checks
Revises: 0006_book_language
"""
from alembic import op


revision = "0007_product_price_checks"
down_revision = "0006_book_language"
branch_labels = None
depends_on = None


def upgrade():
    op.create_check_constraint("products_product_price_positive", "products_product", "price > 0")
    op.create_check_constraint("products_product_offer_price_valid", "products_product",
                               "offer_price IS NULL OR (offer_price >= 0 AND offer_price <= price)")
    op.create_check_constraint("products_product_stock_not_negative", "products_product", "stock >= 0")


def downgrade():
    op.drop_constraint("products_product_stock_not_negative", "products_product", type_="check")
    op.drop_constraint("products_product_offer_price_valid", "products_product", type_="check")
    op.drop_constraint("products_product_price_positive", "products_product", type_="check")
