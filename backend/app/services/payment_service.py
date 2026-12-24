"""M05 business rules: Razorpay checkout (same as the former Django orders app).

1. start_payment: validate the cart, compute the total on the server, create a Razorpay
   order and a PENDING Order holding its id.
2. verify_and_fulfil: check the HMAC signature AND the gateway's own record of the order
   and payment (amount, currency, captured), then lock stock and mark the order PAID.
   If fulfilment fails after the money was captured, the order is marked FAILED with the
   payment id so it can be refunded.
"""
import hashlib
import hmac
import logging
from datetime import datetime, timezone

import razorpay
from sqlalchemy import delete, select
from sqlalchemy.orm import selectinload

from ..core import config
from ..models import Cart, CartItem, Order
from ..utils.exceptions import ApiError
from .order_service import CheckoutError, calculate_total, check_purchasable, create_items_and_deduct_stock, lock_products

logger = logging.getLogger(__name__)


def razorpay_client():
    return razorpay.Client(auth=(config.RAZORPAY_KEY_ID, config.RAZORPAY_KEY_SECRET))


def _configured():
    return bool(config.RAZORPAY_KEY_ID and config.RAZORPAY_KEY_SECRET)


def _paise(amount):
    return int(amount * 100)  # Razorpay expects paise (INR x 100)


def start_payment(db, user, shipping):
    """Returns (razorpay_order_id, amount_paise, db_order_id)."""
    cart = db.scalar(select(Cart).options(selectinload(Cart.items).selectinload(CartItem.product))
                     .where(Cart.user_id == user.id))
    if cart is None:
        raise ApiError(404, {"error": "Cart not found"})
    items = list(cart.items)
    if not items:
        raise ApiError(400, {"error": "Cart is empty"})
    # Check stock BEFORE taking money, so a customer can't pay for an unavailable book
    try:
        check_purchasable(items)
    except CheckoutError as exc:
        raise ApiError(400, {"error": str(exc)})
    if not _configured():
        logger.error("Razorpay keys are not configured; cannot start online payment.")
        raise ApiError(503, {"error": "Online payment is currently unavailable. Please use Cash on Delivery."})

    total = calculate_total(items)  # server-side; the client can't change it
    amount = _paise(total)
    try:
        gateway_order = razorpay_client().order.create({"amount": amount, "currency": "INR", "payment_capture": 1})
    except Exception:
        logger.exception("Razorpay order creation failed for user %s", user.id)
        raise ApiError(502, {"error": "Unable to start online payment right now. Please try again."})

    order = Order(user_id=user.id, total_price=total, status="PENDING", razorpay_order_id=gateway_order["id"],
                  created_at=datetime.now(timezone.utc), **shipping)
    db.add(order)
    db.commit()
    return gateway_order["id"], amount, order.id


def _pending_order(db, user, db_order_id, razorpay_order_id, for_update=False):
    query = select(Order).where(Order.id == db_order_id, Order.user_id == user.id,
                                Order.razorpay_order_id == razorpay_order_id, Order.status == "PENDING")
    order = db.scalar(query.with_for_update() if for_update else query)
    if order is None:
        raise ApiError(404, {"error": "Order not found or already processed"})
    return order


def _signature_is_valid(razorpay_order_id, payment_id, signature):
    message = f"{razorpay_order_id}|{payment_id}".encode()
    expected = hmac.new(config.RAZORPAY_KEY_SECRET.encode(), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


def _gateway_confirms(razorpay_order_id, payment_id, expected_amount, order_id):
    """Ask Razorpay itself: is this order paid and this payment captured for exactly this amount?"""
    try:
        client = razorpay_client()
        gateway_order = client.order.fetch(razorpay_order_id)
        payment = client.payment.fetch(payment_id)
    except Exception:
        logger.exception("Razorpay verification lookup failed for order %s", order_id)
        raise ApiError(502, {"error": "Unable to verify payment with Razorpay."})
    return (
        gateway_order.get("id") == razorpay_order_id
        and gateway_order.get("amount") == expected_amount
        and gateway_order.get("currency") == "INR"
        and gateway_order.get("status") == "paid"
        and payment.get("order_id") == razorpay_order_id
        and payment.get("amount") == expected_amount
        and payment.get("currency") == "INR"
        and payment.get("status") == "captured"
        and payment.get("captured") in (True, 1, "1")
    )


def verify_and_fulfil(db, user, razorpay_order_id, payment_id, signature, db_order_id):
    """Returns the PAID order's id, or raises (400/404/502/503) with Django's messages."""
    if not _configured():
        logger.error("Razorpay keys are not configured; cannot verify payment.")
        raise ApiError(503, {"error": "Unable to verify payment right now."})

    order = _pending_order(db, user, db_order_id, razorpay_order_id)
    if not _signature_is_valid(razorpay_order_id, payment_id, signature):
        raise ApiError(400, {"error": "Payment verification failed. Invalid signature."})
    if not _gateway_confirms(razorpay_order_id, payment_id, _paise(order.total_price), order.id):
        raise ApiError(400, {"error": "Payment verification failed. Gateway payment details do not match the order."})
    db.rollback()  # end the read transaction; everything below runs locked in one transaction

    # Lock the order: a second, simultaneous verify of the same payment waits here and then gets a 404
    order = _pending_order(db, user, db_order_id, razorpay_order_id, for_update=True)
    if db.scalar(select(Order.id).where(Order.razorpay_payment_id == payment_id, Order.id != order.id)):
        db.rollback()
        raise ApiError(400, {"error": "Payment has already been processed"})

    cart = db.scalar(select(Cart).where(Cart.user_id == user.id).with_for_update())
    items = list(db.scalars(select(CartItem).where(CartItem.cart_id == cart.id).order_by(CartItem.id))) if cart else []
    try:
        if not items:
            raise CheckoutError("Cart is empty")
        lock_products(db, items)
        if calculate_total(items) != order.total_price:
            raise CheckoutError("Cart changed after payment was created. Please start checkout again.")
        check_purchasable(items)
    except CheckoutError as exc:
        # The money HAS been captured: record it on a FAILED order so it can be refunded
        order.status = "FAILED"
        order.razorpay_payment_id = payment_id
        order.razorpay_signature = signature
        db.commit()
        logger.error("REFUND REQUIRED: payment %s captured for order %s but fulfilment failed: %s", payment_id, order.id, exc)
        raise ApiError(400, {"error": f"{exc} Your payment was received and will be refunded."})

    create_items_and_deduct_stock(db, order, items)
    order.status = "PAID"
    order.razorpay_payment_id = payment_id
    order.razorpay_signature = signature
    db.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
    db.commit()
    return order.id
