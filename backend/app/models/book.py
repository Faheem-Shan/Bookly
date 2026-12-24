"""Catalogue tables (products_*), shared with Django."""
from datetime import datetime
from decimal import Decimal

from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database.base import Base


class Category(Base):
    __tablename__ = "products_category"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


# The languages a book can be in. To add one, add it here (no migration needed).
LANGUAGES = ("English", "Malayalam", "Hindi", "Tamil")


class Product(Base):
    __tablename__ = "products_product"
    # The database also refuses impossible prices and stock (the API checks them first)
    __table_args__ = (
        CheckConstraint("price > 0", name="products_product_price_positive"),
        CheckConstraint("offer_price IS NULL OR (offer_price >= 0 AND offer_price <= price)",
                        name="products_product_offer_price_valid"),
        CheckConstraint("stock >= 0", name="products_product_stock_not_negative"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    # RESTRICT: the database refuses to delete a category that still has books (Django used CASCADE)
    category_id: Mapped[int] = mapped_column(ForeignKey("products_category.id", ondelete="RESTRICT"))
    title: Mapped[str] = mapped_column(String(200))
    author: Mapped[str] = mapped_column(String(200))
    language: Mapped[str] = mapped_column(String(20), default="English", server_default="English")
    description: Mapped[str] = mapped_column(Text)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    offer_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    stock: Mapped[int] = mapped_column(Integer, default=0)
    popular: Mapped[bool] = mapped_column(Boolean, default=False)
    image: Mapped[str | None] = mapped_column(String(100))  # path relative to MEDIA_ROOT, e.g. "products/x.jpg"
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False)

    category: Mapped[Category] = relationship()

    @property
    def effective_price(self):
        return self.offer_price or self.price
