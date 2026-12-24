"""M01 business rules: registration, login, refresh rotation, revocation, password changes.

Same behaviour as the former Django accounts app. Raises ApiError with the same bodies the frontend expects.
"""
import logging
import re
from datetime import datetime, timezone

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import func, select

from ..core.security import (
    EMAIL_CHANGE_SALT, RESET_SALT, VERIFY_SALT, TokenError, check_user_token, decode_jwt, decode_uid, encode_uid,
    hash_password, make_jwt, make_user_token, password_errors, user_attributes, verify_password,
)
from ..database.connection import SessionLocal
from ..models import BlacklistedToken, OutstandingToken, Profile, User
from ..utils.exceptions import ApiError
from . import email_service

logger = logging.getLogger(__name__)

USERNAME_PATTERN = re.compile(r"^[\w.@+-]+\Z")  # Django's UnicodeUsernameValidator


def _now():
    return datetime.now(timezone.utc)


# ── Refresh tokens (stored like simplejwt's token_blacklist app) ─────────────

def _record_refresh(db, token, claims, user_id):
    outstanding = OutstandingToken(
        token=token, jti=claims["jti"], user_id=user_id,
        created_at=datetime.fromtimestamp(claims["iat"], timezone.utc),
        expires_at=datetime.fromtimestamp(claims["exp"], timezone.utc))
    db.add(outstanding)
    return outstanding


def issue_tokens(db, user, mfa=False):
    refresh, claims = make_jwt(user.id, "refresh", mfa)
    _record_refresh(db, refresh, claims, user.id)
    access, _ = make_jwt(user.id, "access", mfa)
    return access, refresh


def _outstanding(db, claims):
    return db.scalar(select(OutstandingToken).where(OutstandingToken.jti == claims["jti"]))


def _is_blacklisted(db, outstanding):
    return outstanding is not None and db.scalar(
        select(BlacklistedToken).where(BlacklistedToken.token_id == outstanding.id)) is not None


def _blacklist(db, outstanding):
    if not _is_blacklisted(db, outstanding):
        db.add(BlacklistedToken(token_id=outstanding.id, blacklisted_at=_now()))


def valid_refresh_claims(db, token):
    """Decode a refresh token and refuse it if it was revoked. Raises TokenError."""
    claims = decode_jwt(token, "refresh")
    if _is_blacklisted(db, _outstanding(db, claims)):
        raise TokenError("Token is blacklisted")
    return claims


def revoke_all_refresh_tokens(db, user):
    for outstanding in db.scalars(select(OutstandingToken).where(OutstandingToken.user_id == user.id)):
        _blacklist(db, outstanding)


# ── Registration and email verification ──────────────────────────────────────

def _registration_errors(db, username, email, password):
    errors = {}
    if not username:
        errors["username"] = ["This field is required."]
    elif len(username) > 150 or not USERNAME_PATTERN.match(username):
        errors["username"] = ["Enter a valid username. This value may contain only letters, numbers, and @/./+/-/_ characters."]
    elif db.scalar(select(User.id).where(User.username == username)):
        errors["username"] = ["A user with that username already exists."]

    if not email:
        errors["email"] = ["This field is required."]
    else:
        try:
            validate_email(email, check_deliverability=False)
        except EmailNotValidError:
            errors["email"] = ["Enter a valid email address."]
        else:
            if db.scalar(select(User.id).where(func.lower(User.email) == email.lower())):
                errors["email"] = ["An account with this email address already exists."]

    if not password:
        errors["password"] = ["This field is required."]
    elif "username" not in errors and "email" not in errors:
        problems = password_errors(password, user_attributes(username=username, email=email))
        if problems:
            errors["password"] = problems
    return errors


def register(db, username, email, password, confirm_password=None):
    """Create an inactive user + profile and email a verification link.

    The user and the queued email are saved in one transaction. If sending fails, the account
    still exists and the email is retried (see email_service), so the user isn't asked to start over.
    """
    errors = _registration_errors(db, username, email, password)
    # The sign-up form sends both boxes; checked here too so the rule doesn't live only in the browser
    if confirm_password is not None and confirm_password != password:
        errors["confirm_password"] = ["The two passwords don't match."]
    if errors:
        raise ApiError(400, errors)

    user = User(username=username, email=email, password=hash_password(password), is_active=False,
                is_staff=False, is_superuser=False, first_name="", last_name="", date_joined=_now())
    db.add(user)
    db.flush()
    db.add(Profile(user_id=user.id, role="user", is_blocked=False))
    email = email_service.queue_verification_email(db, user, encode_uid(user.id), make_user_token(user, VERIFY_SALT))
    db.commit()
    email_service.deliver(email.id)  # now; if it fails, the retry loop sends it later


def user_from_uid(db, uidb64):
    user_id = decode_uid(uidb64) if isinstance(uidb64, str) else None
    return db.get(User, user_id) if user_id is not None else None


def verify_email(db, uid, token):
    """Returns the success message, or raises a 400."""
    if not uid or not token:
        raise ApiError(400, {"error": "Invalid verification link."})
    user = user_from_uid(db, uid)
    if user is None:
        raise ApiError(400, {"error": "Invalid or expired verification link."})
    if user.is_active:
        return "This email is already verified. You can log in."
    # Links sent before the dedicated verification salt existed used the reset salt
    if not (check_user_token(user, token, VERIFY_SALT) or check_user_token(user, token, RESET_SALT)):
        raise ApiError(400, {"error": "Invalid or expired verification link."})
    user.is_active = True
    db.commit()
    return "Email verified successfully. You can now log in."


# ── Login, refresh, logout ───────────────────────────────────────────────────

def login(db, username, password):
    """Returns (user, access, refresh) or raises with Django's messages."""
    if not username or not password:
        raise ApiError(400, {"success": False, "message": "Username and password are required"})
    user = db.scalar(select(User).where(User.username == username))
    if user is None:
        hash_password(password)  # same work as a real check, so timing doesn't reveal which usernames exist
        raise ApiError(401, {"success": False, "message": "Invalid credentials"})
    if not verify_password(password, user.password):
        raise ApiError(401, {"success": False, "message": "Invalid credentials"})
    if not user.is_active:
        raise ApiError(403, {"success": False, "message": "Please verify your email address before logging in."})
    if user.is_blocked:
        raise ApiError(403, {"success": False, "message": "Your account is blocked. Contact support."})
    if user.is_staff and user.profile and user.profile.totp_enabled:
        return user, None, None  # the password was right; the router asks for the 2FA code next
    access, refresh = issue_tokens(db, user)
    db.commit()
    return user, access, refresh


def rotate_refresh_token(db, token):
    """Blacklist the old refresh token and return a new (access, refresh) pair."""
    if not token:
        raise ApiError(400, {"refresh": ["This field is required."]})
    try:
        claims = valid_refresh_claims(db, token)
    except TokenError:
        raise ApiError(401, {"detail": "Token is invalid", "code": "token_not_valid"})
    user = db.get(User, int(claims["user_id"]))
    if user is None or not user.is_active or user.is_blocked:
        raise ApiError(401, {"detail": "No active account found for the given token.", "code": "no_active_account"})
    outstanding = _outstanding(db, claims)
    if outstanding is not None:
        _blacklist(db, outstanding)
    access, refresh = issue_tokens(db, user, mfa=bool(claims.get("mfa")))  # a refresh keeps the 2FA mark
    db.commit()
    return access, refresh


def logout(db, user, token):
    if not token:
        raise ApiError(400, {"detail": "Refresh token is required."})
    try:
        claims = valid_refresh_claims(db, token)
    except TokenError:
        raise ApiError(400, {"detail": "Invalid or expired refresh token."})
    if claims["user_id"] != str(user.id):
        raise ApiError(403, {"detail": "You can only revoke your own refresh token."})
    outstanding = _outstanding(db, claims)
    if outstanding is None:  # issued but never recorded: record it so it can be revoked
        outstanding = _record_refresh(db, token, claims, user.id)
        db.flush()
    _blacklist(db, outstanding)
    db.commit()


# ── Passwords and profile ────────────────────────────────────────────────────

def password_reset_link(db, email):
    """Return (user, uid, token) for a registered email, else None (same answer either way)."""
    if not email:
        return None
    user = db.scalar(select(User).where(func.lower(User.email) == email.lower()).order_by(User.id))
    return (user, encode_uid(user.id), make_user_token(user, RESET_SALT)) if user else None


def send_reset_email(user, uid, token):
    """Runs after the response; a mail failure is logged, never shown."""
    try:
        email_service.send_password_reset_email(user, uid, token)
    except Exception:
        logger.exception("Password reset email could not be sent for user %s", user.id)


def _check_new_password(user, password):
    problems = password_errors(password, user_attributes(user.username, user.email, user.first_name, user.last_name))
    if problems:
        raise ApiError(400, {"error": problems})


def reset_password(db, uid, token, new_password):
    if not uid or not token or not new_password:
        raise ApiError(400, {"error": "Missing required fields."})
    user = user_from_uid(db, uid)
    if user is None or not check_user_token(user, str(token), RESET_SALT):
        raise ApiError(400, {"error": "Invalid or expired reset link."})
    _check_new_password(user, new_password)
    user.password = hash_password(new_password)
    revoke_all_refresh_tokens(db, user)
    db.commit()


def change_password(db, user, current, new, confirm):
    if not current or not new or not confirm:
        raise ApiError(400, {"error": "All password fields are required."})
    if not verify_password(current, user.password):
        raise ApiError(400, {"error": "Current password is incorrect."})
    if new != confirm:
        raise ApiError(400, {"error": "New password and confirm password do not match."})
    _check_new_password(user, new)
    user.password = hash_password(new)
    revoke_all_refresh_tokens(db, user)
    db.commit()


def _email_change_salt(new_email):
    return f"{EMAIL_CHANGE_SALT}:{new_email.lower()}"


def update_profile(db, user, payload):
    """Saves name changes at once. A new email is NOT saved here: a confirmation link goes to the
    new address and the email changes only when it is opened (confirm_email_change), so someone
    with a stolen session can't move the account to their own address.
    Returns the new address waiting for confirmation, or None."""
    for field in ("first_name", "last_name"):
        if isinstance(payload.get(field), str):
            setattr(user, field, payload[field].strip())
    db.commit()

    email = payload.get("email").strip() if isinstance(payload.get("email"), str) else ""
    if not email or email.lower() == (user.email or "").lower():
        return None
    try:
        validate_email(email, check_deliverability=False)
    except EmailNotValidError:
        raise ApiError(400, {"email": ["Enter a valid email address."]})
    if db.scalar(select(User.id).where(func.lower(User.email) == email.lower(), User.id != user.id)):
        raise ApiError(400, {"error": "An account with this email address already exists."})
    return email


def send_email_change_link(user, new_email):
    """Runs after the response; the email queue retries it if sending fails."""
    try:
        email_service.send_email_change_confirmation(user, new_email, encode_uid(user.id),
                                                     make_user_token(user, _email_change_salt(new_email)))
    except Exception:
        logger.exception("Email change confirmation could not be queued for user %s", user.id)


def confirm_email_change(db, uid, new_email, token):
    """Apply a new email address from a confirmation link. Returns the success message."""
    if not all(isinstance(v, str) and v for v in (uid, new_email, token)):
        raise ApiError(400, {"error": "Invalid confirmation link."})
    user = user_from_uid(db, uid)
    if user is None or not check_user_token(user, token, _email_change_salt(new_email)):
        raise ApiError(400, {"error": "Invalid or expired confirmation link."})
    if db.scalar(select(User.id).where(func.lower(User.email) == new_email.lower(), User.id != user.id)):
        raise ApiError(400, {"error": "An account with this email address already exists."})
    user.email = new_email  # the token included the old email, so this link can't be used again
    db.commit()
    return "Your email address has been updated."


def resend_verification(username):
    """Runs after the response (same timing for every username): queue a new verification link if
    this account exists and isn't verified yet, then try to send it."""
    if not username:
        return
    try:
        with SessionLocal() as db:
            user = db.scalar(select(User).where(User.username == username))
            if user is None or user.is_active or not user.email:
                return
            email = email_service.queue_verification_email(db, user, encode_uid(user.id), make_user_token(user, VERIFY_SALT))
            db.commit()
            email_id = email.id
        email_service.deliver(email_id)
    except Exception:
        logger.exception("Verification email could not be resent")


def username_available(db, username):
    if not 3 <= len(username) <= 150:
        raise ApiError(400, {"error": "Username must be between 3 and 150 characters."})
    return db.scalar(select(User.id).where(func.lower(User.username) == username.lower())) is None
