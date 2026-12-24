"""Admin panel JSON (same as the former Django admin_panel app).

Note: where Django put a raw Decimal into the response (order "total", dashboard numbers),
DRF renders it as a JSON number (460.0). Those fields are floats here too.
"""
from ..utils.helpers import iso, media_url, money


def payment_method(order):
    # razorpay_order_id is set when online checkout starts; payment id only once paid
    if order.is_online_payment:
        return "Online (Razorpay)" if order.razorpay_payment_id else "Online (Razorpay) - payment not received"
    return "Cash on Delivery"


def admin_order_json(order):
    return {
        "id": order.id, "order_number": f"ORD-{10000 + order.id}",
        "customer_name": order.user.username, "status": order.status,
        "total": float(order.total_price), "created_at": iso(order.created_at),
        "razorpay_payment_id": order.razorpay_payment_id,
        "razorpay_refund_id": order.razorpay_refund_id,
        "refunded_at": iso(order.refunded_at) if order.refunded_at else None,
        "refundable": order.is_refundable,
        "items": [{
            "product_title": item.product_title,
            "book_title": (item.product_title if item.product_title.strip()
                           else item.product.title if item.product and item.product.title else "Book Item"),
            "quantity": item.quantity, "price": money(item.price),
            "product_image": media_url(None, item.product.image) if item.product else None,
        } for item in order.items],
        "payment_method": payment_method(order),
        "shipping_full_name": order.shipping_full_name, "shipping_phone": order.shipping_phone,
        "shipping_address_line1": order.shipping_address_line1, "shipping_address_line2": order.shipping_address_line2,
        "shipping_city": order.shipping_city, "shipping_state": order.shipping_state,
        "shipping_pincode": order.shipping_pincode,
    }


def dashboard_json(stats, recent_orders, out_of_stock):
    return {
        **stats,
        "recentOrders": [admin_order_json(o) for o in recent_orders],
        "outOfStockProducts": [{"id": p.id, "title": p.title, "price": float(p.price), "category__name": p.category.name}
                               for p in out_of_stock],
    }
