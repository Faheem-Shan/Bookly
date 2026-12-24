"""Orders: shipping-address validation and the order JSON (same as Django's serializers)."""
import re

from ..utils.exceptions import ApiError
from ..utils.helpers import iso, media_url, money

# (field, max length, required) in the same order as ShippingAddressSerializer
ADDRESS_FIELDS = [("full_name", 200, True), ("phone", 20, True), ("address_line1", 255, True),
                  ("address_line2", 255, False), ("city", 100, True), ("state", 100, True), ("pincode", 10, True)]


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


def order_json(order):
    return {
        "id": order.id, "order_number": f"ORD-{10000 + order.id}", "status": order.status,
        "total_price": money(order.total_price), "created_at": iso(order.created_at),
        "razorpay_order_id": order.razorpay_order_id, "razorpay_payment_id": order.razorpay_payment_id,
        "refunded_at": iso(order.refunded_at) if order.refunded_at else None,
        "payment_method": "ONLINE" if order.is_online_payment else "COD",
        "shipping_full_name": order.shipping_full_name, "shipping_phone": order.shipping_phone,
        "shipping_address_line1": order.shipping_address_line1, "shipping_address_line2": order.shipping_address_line2,
        "shipping_city": order.shipping_city, "shipping_state": order.shipping_state,
        "shipping_pincode": order.shipping_pincode,
        "items": [{
            "id": item.id, "product": item.product_id, "product_title": item.product_title,
            "book_title": (item.product_title if item.product_title.strip()
                           else item.product.title if item.product and item.product.title else "Book Item"),
            "quantity": item.quantity, "price": money(item.price),
            "product_image": media_url(None, item.product.image) if item.product else None,
        } for item in order.items],
    }
