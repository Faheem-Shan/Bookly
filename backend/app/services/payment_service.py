"""M05 business rules: Razorpay checkout (same as the former Django orders app).

1. start_payment: validate the cart, compute the total on the server, create a Razorpay
   order and a PENDING Order holding its id.
2. verify_and_fulfil (browser, after checkout): check the HMAC signature AND the gateway's own
   record of the order and payment (amount, currency, captured), then fulfil.
3. handle_webhook (Razorpay, server to server): check the webhook signature and the captured
   payment, then fulfil. This completes orders whose customer closed the browser after paying.
Both use _fulfil, which locks the order, cart and stock and marks the order PAID exactly once.
If fulfilment fails after the money was captured, the order is marked FAILED with the
payment id so it can be refunded.
4. refund_order (admin): full refund of the captured payment of a FAILED or CANCELLED order.
"""
import hashlib
import hmac
import json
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


def _fulfil(db, order_id, payment_id, signature):
    """Lock the order, its cart and stock, and mark it PAID, all in one transaction.

    Returns (outcome, reason):
      "paid"          this call fulfilled the order
      "already_paid"  the order is already PAID with this payment (browser and webhook both came)
      "failed"        money captured but the cart can't be fulfilled: order FAILED for a refund
      "not_pending"   the order is in another state (FAILED, CANCELLED, paid by another payment)
      "duplicate"     this payment id already belongs to another order
    """
    # A second, simultaneous call for the same order waits on this lock. populate_existing makes
    # it read the row as committed by the first call, not the session's cached copy of the order.
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update()
                      .execution_options(populate_existing=True))
    if order.status != "PENDING":
        outcome = "already_paid" if order.status == "PAID" and order.razorpay_payment_id == payment_id else "not_pending"
        db.rollback()
        return outcome, None
    if db.scalar(select(Order.id).where(Order.razorpay_payment_id == payment_id, Order.id != order.id)):
        db.rollback()
        return "duplicate", None

    cart = db.scalar(select(Cart).where(Cart.user_id == order.user_id).with_for_update())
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
        return "failed", str(exc)

    create_items_and_deduct_stock(db, order, items)
    order.status = "PAID"
    order.razorpay_payment_id = payment_id
    order.razorpay_signature = signature
    db.execute(delete(CartItem).where(CartItem.cart_id == cart.id))
    db.commit()
    return "paid", None


def verify_and_fulfil(db, user, razorpay_order_id, payment_id, signature, db_order_id):
    """Returns (order_id, newly_paid), or raises (400/404/502/503) with Django's messages.

    newly_paid is False when the order was already fulfilled with this payment (for example by
    the webhook a moment earlier): the customer still sees success, and nothing runs twice.
    """
    if not _configured():
        logger.error("Razorpay keys are not configured; cannot verify payment.")
        raise ApiError(503, {"error": "Unable to verify payment right now."})

    order = db.scalar(select(Order).where(Order.id == db_order_id, Order.user_id == user.id,
                                          Order.razorpay_order_id == razorpay_order_id))
    if order is None or order.status not in ("PENDING", "PAID"):
        raise ApiError(404, {"error": "Order not found or already processed"})
    if not _signature_is_valid(razorpay_order_id, payment_id, signature):
        raise ApiError(400, {"error": "Payment verification failed. Invalid signature."})
    if order.status == "PAID":
        if order.razorpay_payment_id == payment_id:
            db.rollback()
            return order.id, False
        raise ApiError(404, {"error": "Order not found or already processed"})
    if not _gateway_confirms(razorpay_order_id, payment_id, _paise(order.total_price), order.id):
        raise ApiError(400, {"error": "Payment verification failed. Gateway payment details do not match the order."})
    db.rollback()  # end the read transaction; _fulfil runs locked in its own transaction

    outcome, reason = _fulfil(db, order.id, payment_id, signature)
    if outcome in ("paid", "already_paid"):
        return order.id, outcome == "paid"
    if outcome == "failed":
        raise ApiError(400, {"error": f"{reason} Your payment was received and will be refunded."})
    if outcome == "duplicate":
        raise ApiError(400, {"error": "Payment has already been processed"})
    raise ApiError(404, {"error": "Order not found or already processed"})


FULFIL_EVENTS = ("payment.captured", "order.paid")


def handle_webhook(db, body, signature):
    """Razorpay webhook: returns the order id fulfilled by this call (to send its email), or None.

    Only a correctly signed body is trusted. Events other than a captured payment, unknown
    orders and orders already handled are acknowledged and ignored, so Razorpay stops retrying.
    """
    if not config.RAZORPAY_WEBHOOK_SECRET:
        logger.error("RAZORPAY_WEBHOOK_SECRET is not configured; webhook rejected.")
        raise ApiError(503, {"error": "Webhook is not configured."})
    expected = hmac.new(config.RAZORPAY_WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()
    if not signature or not hmac.compare_digest(expected, signature):
        raise ApiError(400, {"error": "Invalid webhook signature."})
    try:
        event = json.loads(body)
    except ValueError:
        raise ApiError(400, {"error": "Invalid webhook body."})
    if not isinstance(event, dict) or event.get("event") not in FULFIL_EVENTS:
        return None

    payment = ((event.get("payload") or {}).get("payment") or {}).get("entity") or {}
    razorpay_order_id, payment_id = payment.get("order_id"), payment.get("id")
    if not isinstance(razorpay_order_id, str) or not isinstance(payment_id, str):
        logger.warning("Razorpay webhook %s without payment/order id ignored", event.get("event"))
        return None
    order = db.scalar(select(Order).where(Order.razorpay_order_id == razorpay_order_id))
    if order is None:
        logger.warning("Razorpay webhook for unknown order %s ignored", razorpay_order_id)
        return None
    if not (payment.get("status") == "captured" and payment.get("currency") == "INR"
            and payment.get("amount") == _paise(order.total_price)):
        logger.error("Razorpay webhook payment %s does not match order %s; ignored", payment_id, order.id)
        return None
    db.rollback()

    outcome, _ = _fulfil(db, order.id, payment_id, None)
    if outcome == "paid":
        logger.info("Order %s fulfilled by Razorpay webhook (payment %s)", order.id, payment_id)
        return order.id
    return None


def refund_order(db, order_id):
    """Refund the full captured amount of a FAILED or CANCELLED online order. Returns the order.

    The order row stays locked during the Razorpay call, so a second click waits and then
    finds the order already refunded instead of refunding twice.
    """
    if not _configured():
        logger.error("Razorpay keys are not configured; cannot refund.")
        raise ApiError(503, {"error": "Refunds are currently unavailable."})
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update()
                      .execution_options(populate_existing=True))
    if order is None:
        raise ApiError(404, {"error": "Order not found"})
    if order.razorpay_refund_id:
        db.rollback()
        raise ApiError(400, {"error": "This order has already been refunded."})
    if not order.is_refundable:
        db.rollback()
        raise ApiError(400, {"error": "Only failed or cancelled orders with a captured online payment can be refunded."})

    number = f"ORD-{10000 + order.id}"
    try:
        refund = razorpay_client().payment.refund(order.razorpay_payment_id,
                                                  {"amount": _paise(order.total_price), "notes": {"order": number}})
        refund_id = refund["id"]
    except Exception:
        db.rollback()
        logger.exception("Razorpay refund failed for order %s (payment %s)", order.id, order.razorpay_payment_id)
        raise ApiError(502, {"error": "Razorpay could not process the refund. Please try again, "
                                      "or refund it from the Razorpay dashboard."})
    order.razorpay_refund_id = refund_id
    order.refunded_at = datetime.now(timezone.utc)
    db.commit()
    logger.info("Order %s refunded: refund %s for payment %s", order.id, refund_id, order.razorpay_payment_id)
    return order
