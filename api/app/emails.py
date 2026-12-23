"""Verification and password-reset emails (same wording and links as Backend/accounts/tasks.py)."""
import logging
import smtplib
from email.message import EmailMessage

from . import config

logger = logging.getLogger(__name__)
outbox = []  # filled instead of sending when EMAIL_BACKEND=memory (tests)


def _send(to, subject, body):
    if config.EMAIL_BACKEND == "memory":
        outbox.append({"to": to, "subject": subject, "body": body})
        return
    if config.EMAIL_BACKEND == "console":
        print(f"--- email to {to}: {subject}\n{body}\n---")
        return
    message = EmailMessage()
    message["From"] = config.EMAIL_HOST_USER
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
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
