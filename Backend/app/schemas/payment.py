"""Payments: validation of the verify-payment body and the create-payment response."""
from ..utils.exceptions import ApiError


def verification_fields(payload):
    """Return (razorpay_order_id, razorpay_payment_id, razorpay_signature, db_order_id) or raise a 400."""
    order_id = payload.get("razorpay_order_id")
    payment_id = payload.get("razorpay_payment_id")
    signature = payload.get("razorpay_signature")
    db_order_id = payload.get("db_order_id")
    if not all([order_id, payment_id, signature, db_order_id]):
        raise ApiError(400, {"error": "Missing payment verification fields"})
    if not all(isinstance(v, str) for v in (order_id, payment_id, signature)):
        raise ApiError(400, {"error": "Invalid payment verification fields"})
    try:
        db_order_id = int(db_order_id)
    except (TypeError, ValueError):
        raise ApiError(400, {"error": "Invalid order id"})
    return order_id, payment_id, signature, db_order_id


def payment_started_json(razorpay_order_id, amount_paise, key_id, db_order_id):
    return {"razorpay_order_id": razorpay_order_id, "amount": amount_paise, "currency": "INR",
            "key": key_id, "db_order_id": db_order_id}
