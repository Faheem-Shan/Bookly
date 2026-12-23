"""Cart and wishlist tables (cart_*, wishlist_*), shared with Django."""
from datetime import datetime

from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, Integer, Table, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database.base import Base
from .book import Product


class Cart(Base):
    __tablename__ = "cart_cart"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("auth_user.id", ondelete="CASCADE"), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    items: Mapped[list["CartItem"]] = relationship(order_by="CartItem.id")


class CartItem(Base):
    __tablename__ = "cart_cartitem"
    __table_args__ = (UniqueConstraint("cart_id", "product_id"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    cart_id: Mapped[int] = mapped_column(ForeignKey("cart_cart.id", ondelete="CASCADE"))
    product_id: Mapped[int] = mapped_column(ForeignKey("products_product.id", ondelete="CASCADE"))
    quantity: Mapped[int] = mapped_column(Integer, default=1)

    product: Mapped[Product] = relationship()


wishlist_products = Table(
    "wishlist_wishlist_products", Base.metadata,
    Column("id", BigInteger, primary_key=True),
    Column("wishlist_id", ForeignKey("wishlist_wishlist.id", ondelete="CASCADE"), nullable=False),
    Column("product_id", ForeignKey("products_product.id", ondelete="CASCADE"), nullable=False),
    UniqueConstraint("wishlist_id", "product_id"),
)


class Wishlist(Base):
    __tablename__ = "wishlist_wishlist"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("auth_user.id", ondelete="CASCADE"), unique=True)
