"""SQLAlchemy models mapped onto the EXISTING tables created by Django.

Django still owns the schema (its migrations) until the migration to FastAPI is
finished; these models only read and write rows. Do not add columns here without a
Django migration, or the two backends will disagree.
"""
from datetime import datetime

from decimal import Decimal

from sqlalchemy import BigInteger, Boolean, Column, DateTime, ForeignKey, Integer, Numeric, String, Table, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class User(Base):
    __tablename__ = "auth_user"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    password: Mapped[str] = mapped_column(String(128))
    last_login: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_superuser: Mapped[bool] = mapped_column(Boolean, default=False)
    username: Mapped[str] = mapped_column(String(150), unique=True)
    first_name: Mapped[str] = mapped_column(String(150), default="")
    last_name: Mapped[str] = mapped_column(String(150), default="")
    email: Mapped[str] = mapped_column(String(254), default="")
    is_staff: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    date_joined: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    profile: Mapped["Profile | None"] = relationship(back_populates="user", uselist=False)

    @property
    def role(self):
        if self.is_superuser or self.is_staff:
            return "admin"
        return self.profile.role if self.profile else "user"

    @property
    def is_blocked(self):
        return bool(self.profile and self.profile.is_blocked)


class Profile(Base):
    __tablename__ = "accounts_profile"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    role: Mapped[str] = mapped_column(String(10), default="user")
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("auth_user.id", ondelete="CASCADE"), unique=True)

    user: Mapped[User] = relationship(back_populates="profile")


class OutstandingToken(Base):
    """Every issued refresh token (shared with simplejwt's token_blacklist app)."""
    __tablename__ = "token_blacklist_outstandingtoken"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    token: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("auth_user.id", ondelete="SET NULL"))
    jti: Mapped[str] = mapped_column(String(255), unique=True)


class BlacklistedToken(Base):
    __tablename__ = "token_blacklist_blacklistedtoken"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    blacklisted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    token_id: Mapped[int] = mapped_column(ForeignKey("token_blacklist_outstandingtoken.id", ondelete="CASCADE"), unique=True)


class Category(Base):
    __tablename__ = "products_category"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Product(Base):
    __tablename__ = "products_product"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("products_category.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String(200))
    author: Mapped[str] = mapped_column(String(200))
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
    Column("wishlist_id", ForeignKey("wishlist_wishlist.id", ondelete="CASCADE")),
    Column("product_id", ForeignKey("products_product.id", ondelete="CASCADE")),
    UniqueConstraint("wishlist_id", "product_id"),
)


class Wishlist(Base):
    __tablename__ = "wishlist_wishlist"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("auth_user.id", ondelete="CASCADE"), unique=True)


class Order(Base):
    __tablename__ = "orders_order"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("auth_user.id", ondelete="CASCADE"))
    total_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    status: Mapped[str] = mapped_column(String(20), default="PENDING")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    razorpay_order_id: Mapped[str | None] = mapped_column(String(100))
    razorpay_payment_id: Mapped[str | None] = mapped_column(String(100))
    razorpay_signature: Mapped[str | None] = mapped_column(String(200))
    shipping_full_name: Mapped[str] = mapped_column(String(200), default="")
    shipping_phone: Mapped[str] = mapped_column(String(20), default="")
    shipping_address_line1: Mapped[str] = mapped_column(String(255), default="")
    shipping_address_line2: Mapped[str] = mapped_column(String(255), default="")
    shipping_city: Mapped[str] = mapped_column(String(100), default="")
    shipping_state: Mapped[str] = mapped_column(String(100), default="")
    shipping_pincode: Mapped[str] = mapped_column(String(10), default="")

    user: Mapped[User] = relationship()
    items: Mapped[list["OrderItem"]] = relationship(order_by="OrderItem.id")

    @property
    def is_online_payment(self):
        """Razorpay orders get a razorpay_order_id when checkout starts; COD orders never do."""
        return bool(self.razorpay_order_id)


class OrderItem(Base):
    __tablename__ = "orders_orderitem"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders_order.id", ondelete="CASCADE"))
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products_product.id", ondelete="SET NULL"))
    quantity: Mapped[int] = mapped_column(Integer)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))  # snapshot at purchase time
    product_title: Mapped[str] = mapped_column(String(200), default="")  # snapshot

    product: Mapped[Product | None] = relationship()

