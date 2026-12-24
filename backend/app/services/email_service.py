"""All emails: account, order, status and refund (same wording as the former Django apps).

Every email is first stored in the email_outbox table, then sent. If sending fails it stays
queued and is retried after 1 min, 5 min, 30 min and 2 h; after 5 failed attempts it is marked
failed and logged as "EMAIL FAILED". Rows are claimed with SKIP LOCKED, so several API
processes never send the same email twice at the same time.
"""
import html
import logging
import re
import smtplib
import time
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from urllib.parse import quote

from sqlalchemy import delete, select

from ..core import config
from ..database.connection import SessionLocal
from ..models import EmailOutbox

logger = logging.getLogger(__name__)
outbox = []  # filled instead of sending when EMAIL_BACKEND=memory (tests)

RETRY_DELAYS = [timedelta(minutes=1), timedelta(minutes=5), timedelta(minutes=30), timedelta(hours=2)]
MAX_ATTEMPTS = len(RETRY_DELAYS) + 1
KEEP_FINISHED_FOR = timedelta(days=30)  # sent/failed rows (bodies already emptied) are then deleted


def _now():
    return datetime.now(timezone.utc)


def queue(db, to, subject, body, html_body=None):
    """Store an email to send; the caller commits (so it can be saved with other changes). Returns the row."""
    email = EmailOutbox(to_address=to, subject=subject, body=body, html_body=html_body, status="pending",
                        attempts=0, next_attempt_at=_now(), created_at=_now())
    db.add(email)
    db.flush()
    return email


def _send(to, subject, body, html_body=None):
    """Queue the email, then try to deliver it at once. A failed delivery stays queued for a retry."""
    with SessionLocal() as db:
        email_id = queue(db, to, subject, body, html_body).id
        db.commit()
    deliver(email_id)


def deliver(email_id):
    """Send one queued email now, unless another process is already sending it."""
    with SessionLocal() as db:
        email = db.scalar(select(EmailOutbox).where(EmailOutbox.id == email_id, EmailOutbox.status == "pending")
                          .with_for_update(skip_locked=True))
        if email is not None:
            _attempt(db, email)


def deliver_due(limit=50):
    """Retry loop: send queued emails whose next attempt is due. Returns how many were tried."""
    tried = 0
    while tried < limit:
        with SessionLocal() as db:
            email = db.scalar(select(EmailOutbox)
                              .where(EmailOutbox.status == "pending", EmailOutbox.next_attempt_at <= _now())
                              .order_by(EmailOutbox.next_attempt_at).limit(1).with_for_update(skip_locked=True))
            if email is None:
                break
            _attempt(db, email)
        tried += 1
    with SessionLocal() as db:
        db.execute(delete(EmailOutbox).where(EmailOutbox.status.in_(("sent", "failed")),
                                             EmailOutbox.created_at < _now() - KEEP_FINISHED_FOR))
        db.commit()
    return tried


def _attempt(db, email):
    """Try one delivery and record the outcome (runs while the row is locked)."""
    email.attempts += 1
    try:
        _deliver(email.to_address, email.subject, email.body, email.html_body)
    except Exception as exc:
        email.last_error = f"{type(exc).__name__}: {exc}"[:500]
        if email.attempts >= MAX_ATTEMPTS:
            email.status = "failed"
            email.body, email.html_body = "", None
            logger.error("EMAIL FAILED after %s attempts: email %s (%s) to %s: %s",
                         email.attempts, email.id, email.subject, email.to_address, email.last_error)
        else:
            email.next_attempt_at = _now() + RETRY_DELAYS[email.attempts - 1]
            logger.warning("Email %s (%s) not sent, retrying at %s: %s",
                           email.id, email.subject, email.next_attempt_at.isoformat(), email.last_error)
    else:
        email.status = "sent"
        email.sent_at = _now()
        email.last_error = None
        email.body, email.html_body = "", None
    db.commit()


def _deliver(to, subject, body, html_body=None):
    """The transport itself: memory (tests), console, file (local) or Gmail SMTP."""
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


def queue_verification_email(db, user, uid, token):
    """Queued in the registration transaction (saved together with the new user); returns the row."""
    link = f"{config.FRONTEND_BASE_URL}/verify-email?uid={uid}&token={token}"
    return queue(db, user.email, "Verify your Bookly account", (
        f"Hi {user.username},\n\n"
        f"Click the link below to verify your account:\n{link}\n\n"
        "If you did not create this account, please ignore this email."
    ))


def send_email_change_confirmation(user, new_email, uid, token):
    """Sent to the NEW address; the account's email changes only when this link is opened."""
    link = f"{config.FRONTEND_BASE_URL}/confirm-email?uid={uid}&email={quote(new_email)}&token={token}"
    days = config.PASSWORD_RESET_TIMEOUT // 86400
    _send(new_email, "Confirm your new email address - Bookly", (
        f"Hi {user.username},\n\n"
        f"Click the link below to use this address for your Bookly account:\n{link}\n\n"
        "If you did not ask for this, ignore this email; your account keeps its current address. "
        f"This link expires in {days} days."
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

