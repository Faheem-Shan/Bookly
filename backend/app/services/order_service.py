"""M04 business rules: COD checkout and order history (same as the former Django orders app).

The checkout helpers (totals, stock locking, order items) are shared with the Razorpay flow (M05).
"""
import logging
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import and_, delete, not_, select
from sqlalchemy.orm import selectinload

from ..database.connection import SessionLocal
from ..models import Cart, CartItem, Order, OrderItem, Product
from ..utils.exceptions import ApiError
from .email_service import send_order_confirmation

logger = logging.getLogger(__name__)

FREE_SHIPPING_THRESHOLD = Decimal("499.00")
SHIPPING_FEE = Decimal("40.00")


class CheckoutError(Exception):
    """A customer-facing checkout problem, returned as HTTP 400."""


def calculate_total(items):
    subtotal = sum((item.product.effective_price * item.quantity for item in items), Decimal("0"))
    return subtotal + (Decimal("0.00") if subtotal >= FREE_SHIPPING_THRESHOLD else SHIPPING_FEE)


def check_purchasable(items):
    for item in items:
        if item.product.is_deleted:
            raise CheckoutError(f'"{item.product.title}" is no longer available. Please remove it from your cart.')
        if item.product.stock < item.quantity:
            raise CheckoutError(f'Insufficient stock for "{item.product.title}". Available: {item.product.stock}')


def lock_products(db, items):
    """Lock every product in the cart with ONE query, in id order (avoids deadlocks)."""
    ids = sorted({item.product_id for item in items})
    locked = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(ids)).order_by(Product.id).with_for_update())}
    for item in items:
        item.product = locked[item.product_id]


def create_items_and_deduct_stock(db, order, items):
    for item in items:
        db.add(OrderItem(order_id=order.id, product_id=item.product_id, product_title=item.product.title,
                         quantity=item.quantity, price=item.product.effective_price))
        item.product.stock -= item.quantity


def cart_items_for_update(db, user):
    """Lock the user's cart row first: a second, simultaneous checkout (double click) waits
    here, then sees the already-emptied cart instead of placing a duplicate order."""
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id).with_for_update())
    if cart is None:
        raise ApiError(404, {"error": "Cart not found"})
    items = list(db.scalars(select(CartItem).where(CartItem.cart_id == cart.id).order_by(CartItem.id)))
    return cart, items


def send_confirmation(order_id):
    """Runs after the response, in its own session; a mail failure never affects the order."""
    try:
        with SessionLocal() as db:
            order = db.scalar(select(Order).options(selectinload(Order.user), selectinload(Order.items).selectinload(OrderItem.product))
                              .where(Order.id == order_id))
            if order:
                send_order_confirmation(order)
    except Exception:
        logger.exception("Order confirmation email failed for order %s", order_id)


def place_cod_order(db, user, shipping):
    """Create a PENDING COD order from the user's cart in one transaction; returns the order id."""
    cart, items = cart_items_for_update(db, user)
    if not items:
        raise ApiError(400, {"error": "Cart is empty"})
    lock_products(db, items)
    try:
        check_purchasable(items)
    except CheckoutError as exc:
        db.rollback()
        raise ApiError(400, {"error": str(exc)})

    order = Order(user_id=user.id, total_price=calculate_total(items), status="PENDING",
                  created_at=datetime.now(timezone.utc), **shipping)
    db.add(order)
    db.flush()
    create_items_and_deduct_stock(db, order, items)
    db.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
    db.commit()
    return order.id


def order_history(db, user):
    """The user's orders, newest first; abandoned online checkouts (never paid) are hidden."""
    abandoned_online_checkout = and_(Order.razorpay_order_id.is_not(None), Order.razorpay_payment_id.is_(None))
    return db.scalars(
        select(Order).options(selectinload(Order.items).selectinload(OrderItem.product))
        .where(Order.user_id == user.id, not_(abandoned_online_checkout))
        .order_by(Order.created_at.desc())
    ).all()
