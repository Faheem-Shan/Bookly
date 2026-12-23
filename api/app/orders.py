"""M04 Checkout & Orders: /api/orders/ (history) and /api/orders/place-cod/

Port of Backend/orders/views.py. The checkout helpers here (address validation, totals,
stock locking, order items) are shared with the Razorpay flow (M05).
"""
import logging
import re
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, BackgroundTasks, Body, Depends
from sqlalchemy import and_, delete, not_, select
from sqlalchemy.orm import Session, selectinload

from .catalogue import _iso, _money, media_url
from .db import SessionLocal, get_db
from .deps import ApiError, get_current_user
from .emails import send_order_confirmation
from .models import Cart, CartItem, Order, OrderItem, Product, User

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/orders", tags=["orders"])

FREE_SHIPPING_THRESHOLD = Decimal("499.00")
SHIPPING_FEE = Decimal("40.00")

# (field, max length, required) in the same order as ShippingAddressSerializer
ADDRESS_FIELDS = [("full_name", 200, True), ("phone", 20, True), ("address_line1", 255, True),
                  ("address_line2", 255, False), ("city", 100, True), ("state", 100, True), ("pincode", 10, True)]


class CheckoutError(Exception):
    """A customer-facing checkout problem, returned as HTTP 400."""


# ── Shipping address ─────────────────────────────────────────────────────────

def validated_shipping(payload):
    """Return the Order.shipping_* values, or raise a 400 exactly like the Django view."""
    raw = payload.get("shipping_address")
    if not isinstance(raw, dict):
        raise ApiError(400, {"error": "A shipping address is required.", "shipping_address": ["This field is required."]})

    errors, clean = {}, {}
    for field, max_length, required in ADDRESS_FIELDS:
        value = raw.get(field)
        if value is None:
            if required or field in raw:
                errors[field] = ["This field is required." if field not in raw else "This field may not be null."]
            else:
                clean[field] = ""
            continue
        if isinstance(value, (bool, dict, list)):
            errors[field] = ["Not a valid string."]
            continue
        value = str(value).strip()
        if not value and required:
            errors[field] = ["This field may not be blank."]
        elif len(value) > max_length:
            errors[field] = [f"Ensure this field has no more than {max_length} characters."]
        else:
            clean[field] = value

    if "phone" in clean:
        digits = re.sub(r"\D", "", clean["phone"])
        if len(digits) == 12 and digits.startswith("91"):
            digits = digits[2:]
        if re.fullmatch(r"[6-9]\d{9}", digits):
            clean["phone"] = digits
        else:
            errors["phone"] = ["Enter a valid 10-digit mobile number."]
    if "pincode" in clean and not re.fullmatch(r"\d{6}", clean["pincode"]):
        errors["pincode"] = ["Enter a valid 6-digit PIN code."]

    if errors:
        ordered = {f: errors[f] for f, _, _ in ADDRESS_FIELDS if f in errors}
        first = next(iter(ordered))
        raise ApiError(400, {"error": f"Invalid shipping address ({first.replace('_', ' ')}): {ordered[first][0]}",
                             "shipping_address": ordered})
    return {f"shipping_{key}": value for key, value in clean.items()}


# ── Checkout helpers (shared with M05 Razorpay) ──────────────────────────────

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


def queue_confirmation_email(background, order_id):
    background.add_task(_send_confirmation, order_id)


def _send_confirmation(order_id):
    """Runs after the response, in its own session; a mail failure never affects the order."""
    try:
        with SessionLocal() as db:
            order = db.scalar(select(Order).options(selectinload(Order.user), selectinload(Order.items).selectinload(OrderItem.product))
                              .where(Order.id == order_id))
            if order:
                send_order_confirmation(order)
    except Exception:
        logger.exception("Order confirmation email failed for order %s", order_id)


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/place-cod/")
def place_cod_order(background: BackgroundTasks, payload: dict = Body(default={}),
                    user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    shipping = validated_shipping(payload)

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

    queue_confirmation_email(background, order.id)
    return {"message": "COD order placed successfully.", "order_id": order.id}


def order_json(order):
    return {
        "id": order.id, "order_number": f"ORD-{10000 + order.id}", "status": order.status,
        "total_price": _money(order.total_price), "created_at": _iso(order.created_at),
        "razorpay_order_id": order.razorpay_order_id, "razorpay_payment_id": order.razorpay_payment_id,
        "payment_method": "ONLINE" if order.is_online_payment else "COD",
        "shipping_full_name": order.shipping_full_name, "shipping_phone": order.shipping_phone,
        "shipping_address_line1": order.shipping_address_line1, "shipping_address_line2": order.shipping_address_line2,
        "shipping_city": order.shipping_city, "shipping_state": order.shipping_state,
        "shipping_pincode": order.shipping_pincode,
        "items": [{
            "id": item.id, "product": item.product_id, "product_title": item.product_title,
            "book_title": (item.product_title if item.product_title.strip()
                           else item.product.title if item.product and item.product.title else "Book Item"),
            "quantity": item.quantity, "price": _money(item.price),
            "product_image": media_url(None, item.product.image) if item.product else None,
        } for item in order.items],
    }


@router.get("/")
def order_history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    abandoned_online_checkout = and_(Order.razorpay_order_id.is_not(None), Order.razorpay_payment_id.is_(None))
    orders = db.scalars(
        select(Order).options(selectinload(Order.items).selectinload(OrderItem.product))
        .where(Order.user_id == user.id, not_(abandoned_online_checkout))
        .order_by(Order.created_at.desc())
    ).all()
    return [order_json(o) for o in orders]
