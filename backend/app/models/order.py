"""Order tables (orders_*), shared with Django. Razorpay references live on Order."""
from datetime import datetime
from decimal import Decimal

from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database.base import Base
from .book import Product
from .user import User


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
    # Set when an admin refunds the captured payment (full amount)
    razorpay_refund_id: Mapped[str | None] = mapped_column(String(100))
    refunded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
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

    @property
    def is_refundable(self):
        """Money was captured, the order will not be delivered, and it hasn't been refunded yet."""
        return bool(self.razorpay_payment_id) and not self.razorpay_refund_id and self.status in ("FAILED", "CANCELLED")


class OrderItem(Base):
    __tablename__ = "orders_orderitem"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders_order.id", ondelete="CASCADE"))
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products_product.id", ondelete="SET NULL"))
    quantity: Mapped[int] = mapped_column(Integer)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))  # snapshot at purchase time
    product_title: Mapped[str] = mapped_column(String(200), default="")  # snapshot

    product: Mapped[Product | None] = relationship()
