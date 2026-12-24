"""Database-level ON DELETE rules for every foreign key (replaces Django's Python cascades).

Django created its foreign keys without ON DELETE and enforced CASCADE / SET NULL in Python.
With Django removed, the database must do it. Each foreign key is dropped (whatever name
Django gave it) and re-created with an explicit name and rule. No data changes.

One deliberate change: products_product.category_id is RESTRICT (Django: CASCADE), so a
category that still has books can never be deleted by accident.

Revision ID: 0002_database_delete_rules
Revises: 0001_baseline
Create Date: 2026-12-24
"""
import sqlalchemy as sa
from alembic import op

revision = "0002_database_delete_rules"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None

# (table, column, referenced table, ON DELETE)
FOREIGN_KEYS = [
    ("accounts_profile", "user_id", "auth_user", "CASCADE"),
    ("token_blacklist_outstandingtoken", "user_id", "auth_user", "SET NULL"),
    ("token_blacklist_blacklistedtoken", "token_id", "token_blacklist_outstandingtoken", "CASCADE"),
    ("products_product", "category_id", "products_category", "RESTRICT"),
    ("cart_cart", "user_id", "auth_user", "CASCADE"),
    ("cart_cartitem", "cart_id", "cart_cart", "CASCADE"),
    ("cart_cartitem", "product_id", "products_product", "CASCADE"),
    ("wishlist_wishlist", "user_id", "auth_user", "CASCADE"),
    ("wishlist_wishlist_products", "wishlist_id", "wishlist_wishlist", "CASCADE"),
    ("wishlist_wishlist_products", "product_id", "products_product", "CASCADE"),
    ("orders_order", "user_id", "auth_user", "CASCADE"),
    ("orders_orderitem", "order_id", "orders_order", "CASCADE"),
    ("orders_orderitem", "product_id", "products_product", "SET NULL"),
]


def _name(table, column):
    return f"fk_{table}_{column}"[:63]  # PostgreSQL identifier limit


def _drop_existing(table, column):
    """Drop the foreign key on table.column, whatever it is called."""
    for fk in sa.inspect(op.get_bind()).get_foreign_keys(table):
        if fk["constrained_columns"] == [column]:
            op.drop_constraint(fk["name"], table, type_="foreignkey")


def upgrade():
    for table, column, target, rule in FOREIGN_KEYS:
        _drop_existing(table, column)
        op.create_foreign_key(_name(table, column), table, target, [column], ["id"], ondelete=rule)


def downgrade():
    # Back to Django's style: no ON DELETE, deferrable until commit
    for table, column, target, _rule in FOREIGN_KEYS:
        _drop_existing(table, column)
        op.create_foreign_key(_name(table, column), table, target, [column], ["id"],
                              deferrable=True, initially="DEFERRED")
