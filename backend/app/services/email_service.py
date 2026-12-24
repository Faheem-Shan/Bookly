"""Verification and password-reset emails (same wording and links as the former Django accounts app)."""
import html
import logging
import re
import smtplib
import time
from email.message import EmailMessage

from ..core import config

logger = logging.getLogger(__name__)
outbox = []  # filled instead of sending when EMAIL_BACKEND=memory (tests)


def _send(to, subject, body, html_body=None):
    if config.EMAIL_BACKEND == "memory":
        outbox.append({"to": to, "subject": subject, "body": body, "html": html_body})
        return
    if config.EMAIL_BACKEND == "console":
        print(f"--- email to {to}: {subject}\n{body}\n---")
        return
    if config.EMAIL_BACKEND == "file":  # local development: read links without sending mail
        config.EMAIL_FILE_PATH.mkdir(parents=True, exist_ok=True)
        name = f"{time.strftime('%Y%m%d-%H%M%S')}-{time.monotonic_ns()}.txt"
        (config.EMAIL_FILE_PATH / name).write_text(f"To: {to}\nSubject: {subject}\n\n{body}\n", encoding="utf-8")
        return
    message = EmailMessage()
    message["From"] = config.EMAIL_HOST_USER
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    if html_body:
        message.add_alternative(html_body, subtype="html")
    with smtplib.SMTP(config.EMAIL_HOST, config.EMAIL_PORT, timeout=15) as smtp:
        smtp.starttls()
        smtp.login(config.EMAIL_HOST_USER, config.EMAIL_HOST_PASSWORD)
        smtp.send_message(message)


def send_verification_email(user, uid, token):
    link = f"{config.FRONTEND_BASE_URL}/verify-email?uid={uid}&token={token}"
    _send(user.email, "Verify your Bookly account", (
        f"Hi {user.username},\n\n"
        f"Click the link below to verify your account:\n{link}\n\n"
        "If you did not create this account, please ignore this email."
    ))


def send_password_reset_email(user, uid, token):
    link = f"{config.FRONTEND_BASE_URL}/reset-password?uid={uid}&token={token}"
    days = config.PASSWORD_RESET_TIMEOUT // 86400
    _send(user.email, "Password Reset Request - Bookly", (
        f"Hi {user.username},\n\n"
        f"Click the link below to reset your password:\n{link}\n\n"
        "If you did not request this, please ignore this email. "
        f"This link will expire in {days} days for your security."
    ))


def send_order_confirmation(order):
    """Same subject, content and escaping as the former Django orders app send_order_confirmation_email."""
    if not order.user.email:
        logger.warning("Order %s: customer has no email address.", order.id)
        return
    number = f"ORD-{10000 + order.id}"
    name = html.escape(order.shipping_full_name or f"{order.user.first_name} {order.user.last_name}".strip() or order.user.username)
    payment = "Online (Razorpay)" if order.is_online_payment else "Cash on Delivery (COD)"
    address = (html.escape(f"{order.shipping_address_line1}, {order.shipping_city}, {order.shipping_state} - {order.shipping_pincode}")
               if order.shipping_address_line1 else "Standard Delivery Address")
    rows = "".join(
        f'<tr><td style="padding:12px;border-bottom:1px solid #edf2f7"><strong>{html.escape(item.product_title or (item.product.title if item.product else "Book"))}</strong></td>'
        f'<td style="padding:12px;border-bottom:1px solid #edf2f7;text-align:center">{item.quantity}</td>'
        f'<td style="padding:12px;border-bottom:1px solid #edf2f7;text-align:right">&#8377;{item.price * item.quantity:.2f}</td></tr>'
        for item in order.items)
    html_body = f"""<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="font-family:Segoe UI,Roboto,Arial,sans-serif;background:#f7fafc;margin:0;padding:20px">
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden">
<div style="background:#0f172a;color:#fff;padding:32px 24px;text-align:center"><h1 style="margin:0">&#128218; Bookstore</h1><p style="margin:8px 0 0;color:#94a3b8">Thank you for your order!</p></div>
<div style="padding:32px 24px">
<h2 style="margin:0 0 8px;font-size:18px">Hi {name},</h2>
<p>Your order <strong>{number}</strong> has been successfully placed. We are preparing it for shipment!</p>
<p><strong>Order Number:</strong> {number}<br><strong>Payment Method:</strong> {payment}<br><strong>Delivery Address:</strong> {address}</p>
<table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left">Item</th><th>Qty</th><th style="text-align:right">Price</th></tr></thead><tbody>{rows}</tbody></table>
<p style="font-size:16px;font-weight:700">Total Paid / Payable: &#8377;{order.total_price:.2f}</p>
<p style="text-align:center"><a href="{config.FRONTEND_BASE_URL}/my-orders" style="background:#0f172a;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none">Track Order Online</a></p>
</div><div style="text-align:center;padding:24px;font-size:12px;color:#94a3b8">If you have questions, reply directly to this email.<br>&copy; Bookstore Inc. All rights reserved.</div>
</div></body></html>"""
    plain = html.unescape(re.sub(r"<[^>]+>", " ", html_body))
    _send(order.user.email, f"Order Confirmed: {number} - Bookstore", re.sub(r"[ \t]+", " ", plain), html_body)


STATUS_COPY = {  # status -> (title, badge, badge background, badge colour, message with {number})
    "SHIPPED": ("&#128666; Your Order is on the Way!", "Shipped", "#eff6ff", "#1d4ed8",
                "Great news! Your order <strong>{number}</strong> has been shipped and is heading your way."),
    "DELIVERED": ("&#127881; Your Order Has Been Delivered!", "Delivered", "#ecfdf5", "#047857",
                  "Your order <strong>{number}</strong> has been delivered. We hope you enjoy your books!"),
    "CANCELLED": ("Order Cancelled", "Cancelled", "#fef2f2", "#b91c1c",
                  "Your order <strong>{number}</strong> has been cancelled. If this was a mistake, please reach out to us."),
    # Not an order status: sent when an admin refunds the payment
    "REFUNDED": ("Refund Issued", "Refunded", "#ecfdf5", "#047857",
                 "We have refunded the payment for your order <strong>{number}</strong>. "
                 "It usually reaches your account within 5-7 working days, depending on your bank."),
}


def send_order_status_email(order, new_status):
    """Same subject and wording as the former Django orders app send_order_status_email."""
    if not order.user.email:
        return
    number = f"ORD-{10000 + order.id}"
    name = html.escape(order.shipping_full_name or f"{order.user.first_name} {order.user.last_name}".strip() or order.user.username)
    status = str(new_status).upper()
    title, badge, background, colour, message = STATUS_COPY.get(status, (
        html.escape(f"Order Status Update: {new_status}"), html.escape(str(new_status).capitalize()), "#f3f4f6", "#374151",
        "The status of your order <strong>{number}</strong> has been updated to <strong>" + html.escape(str(new_status)) + "</strong>."))
    html_body = f"""<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="font-family:Segoe UI,Roboto,Arial,sans-serif;background:#f7fafc;margin:0;padding:20px">
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden">
<div style="background:#0f172a;color:#fff;padding:32px 24px;text-align:center"><h1 style="margin:0">&#128218; Bookstore</h1></div>
<div style="padding:32px 24px">
<span style="display:inline-block;background:{background};color:{colour};font-weight:700;padding:6px 14px;border-radius:9999px">{badge}</span>
<h2 style="margin:16px 0 12px;font-size:20px">{title}</h2>
<p>Hi {name},<br><br>{message.format(number=number)}</p>
<p><strong>Order ID:</strong> {number}<br><strong>Total:</strong> &#8377;{order.total_price:.2f}</p>
<p style="text-align:center"><a href="{config.FRONTEND_BASE_URL}/my-orders" style="background:#0f172a;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none">View Order Details</a></p>
</div><div style="text-align:center;padding:24px;font-size:12px;color:#94a3b8">Thank you for shopping with Bookstore!<br>&copy; Bookstore Inc. All rights reserved.</div>
</div></body></html>"""
    plain = html.unescape(re.sub(r"<[^>]+>", " ", html_body))
    _send(order.user.email, f"Update on {number}: {html.unescape(badge)} - Bookstore", re.sub(r"[ \t]+", " ", plain), html_body)

