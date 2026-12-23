"""M01 Accounts & Authentication: /api/auth/*

Same URLs, request bodies and response JSON as Backend/accounts/ (see docs/API.md),
so the React app can switch to this backend without changes.
"""
import logging
import re
from datetime import datetime, timezone

from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, BackgroundTasks, Body, Depends, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import emails
from .db import get_db
from .deps import ApiError, get_current_user, throttle
from .models import BlacklistedToken, OutstandingToken, Profile, User
from .security import (
    RESET_SALT, VERIFY_SALT, TokenError, check_user_token, decode_jwt, decode_uid, encode_uid,
    hash_password, make_jwt, make_user_token, password_errors, user_attributes, verify_password,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["auth"])

USERNAME_PATTERN = re.compile(r"^[\w.@+-]+\Z")  # Django's UnicodeUsernameValidator


def _text(payload, key):
    value = payload.get(key)
    return value.strip() if isinstance(value, str) else ""


def user_json(user):
    return {
        "id": user.id, "username": user.username, "email": user.email,
        "first_name": user.first_name, "last_name": user.last_name,
        "role": user.role, "is_blocked": user.is_blocked,
        "date_joined": user.date_joined.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
    }


def _now():
    return datetime.now(timezone.utc)


# ── Refresh tokens (stored like simplejwt's token_blacklist app) ─────────────

def issue_tokens(db, user):
    refresh, claims = make_jwt(user.id, "refresh")
    db.add(OutstandingToken(
        token=refresh, jti=claims["jti"], user_id=user.id,
        created_at=datetime.fromtimestamp(claims["iat"], timezone.utc),
        expires_at=datetime.fromtimestamp(claims["exp"], timezone.utc),
    ))
    access, _ = make_jwt(user.id, "access")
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


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.post("/register/", status_code=201, dependencies=[Depends(throttle("auth"))])
def register(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    username, email = _text(payload, "username"), _text(payload, "email")
    password = payload.get("password") if isinstance(payload.get("password"), str) else ""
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

    if errors:
        raise ApiError(400, errors)

    user = User(username=username, email=email, password=hash_password(password), is_active=False,
                is_staff=False, is_superuser=False, first_name="", last_name="", date_joined=_now())
    db.add(user)
    db.flush()
    db.add(Profile(user_id=user.id, role="user", is_blocked=False))

    try:
        emails.send_verification_email(user, encode_uid(user.id), make_user_token(user, VERIFY_SALT))
    except Exception:
        logger.exception("Verification email could not be sent for new user %s", user.id)
        db.rollback()  # nothing is saved: the user can simply register again
        raise ApiError(503, {"error": "Registration email could not be sent. Please try again."})

    db.commit()
    return {"success": True, "message": "Registration successful. Please verify your email before logging in."}


@router.post("/login/", dependencies=[Depends(throttle("auth"))])
def login(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    username = _text(payload, "username")
    password = payload.get("password") if isinstance(payload.get("password"), str) else ""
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

    access, refresh = issue_tokens(db, user)
    db.commit()
    data = user_json(user)
    data["role"] = "admin" if user.is_staff else "user"  # same rule as Django's LoginView
    return {"success": True, "access": access, "refresh": refresh, "user": data}


@router.post("/token/refresh/")
def refresh_token(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    """Rotate: the old refresh token is blacklisted and a new pair is returned."""
    token = payload.get("refresh")
    if not isinstance(token, str) or not token:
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
    access, refresh = issue_tokens(db, user)
    db.commit()
    return {"access": access, "refresh": refresh}


@router.post("/logout/", status_code=204)
def logout(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    token = payload.get("refresh")
    if not isinstance(token, str) or not token:
        raise ApiError(400, {"detail": "Refresh token is required."})
    try:
        claims = valid_refresh_claims(db, token)
    except TokenError:
        raise ApiError(400, {"detail": "Invalid or expired refresh token."})
    if claims["user_id"] != str(user.id):
        raise ApiError(403, {"detail": "You can only revoke your own refresh token."})

    outstanding = _outstanding(db, claims)
    if outstanding is None:  # issued but never recorded: record it so it can be revoked
        outstanding = OutstandingToken(
            token=token, jti=claims["jti"], user_id=user.id,
            created_at=datetime.fromtimestamp(claims["iat"], timezone.utc),
            expires_at=datetime.fromtimestamp(claims["exp"], timezone.utc))
        db.add(outstanding)
        db.flush()
    _blacklist(db, outstanding)
    db.commit()
    return Response(status_code=204)


@router.get("/check-username/", dependencies=[Depends(throttle("username_check"))])
def check_username(username: str = "", db: Session = Depends(get_db)):
    username = username.strip()
    if not 3 <= len(username) <= 150:
        raise ApiError(400, {"error": "Username must be between 3 and 150 characters."})
    taken = db.scalar(select(User.id).where(func.lower(User.username) == username.lower()))
    return {"available": taken is None}


@router.post("/forgot-password/", dependencies=[Depends(throttle("auth"))])
def forgot_password(background: BackgroundTasks, payload: dict = Body(default={}), db: Session = Depends(get_db)):
    email = _text(payload, "email")
    user = db.scalar(select(User).where(func.lower(User.email) == email.lower()).order_by(User.id)) if email else None
    if user:
        # Sent after the response, so response time doesn't reveal which emails are registered
        background.add_task(_send_reset_email, user, encode_uid(user.id), make_user_token(user, RESET_SALT))
    return {"message": "If an account exists with this email, a reset link has been sent."}


def _send_reset_email(user, uid, token):
    try:
        emails.send_password_reset_email(user, uid, token)
    except Exception:
        logger.exception("Password reset email could not be sent for user %s", user.id)


def _user_from_uid(db, uidb64):
    user_id = decode_uid(uidb64) if isinstance(uidb64, str) else None
    return db.get(User, user_id) if user_id is not None else None


@router.get("/verify-email/")
def verify_email(uid: str = "", token: str = "", db: Session = Depends(get_db)):
    if not uid or not token:
        raise ApiError(400, {"error": "Invalid verification link."})
    user = _user_from_uid(db, uid)
    if user is None:
        raise ApiError(400, {"error": "Invalid or expired verification link."})
    if user.is_active:
        return {"message": "This email is already verified. You can log in."}
    # Links sent before the dedicated verification salt existed used the reset salt
    if not (check_user_token(user, token, VERIFY_SALT) or check_user_token(user, token, RESET_SALT)):
        raise ApiError(400, {"error": "Invalid or expired verification link."})
    user.is_active = True
    db.commit()
    return {"message": "Email verified successfully. You can now log in."}


@router.post("/reset-password/", dependencies=[Depends(throttle("auth"))])
def reset_password(payload: dict = Body(default={}), db: Session = Depends(get_db)):
    uid, token = payload.get("uid"), payload.get("token")
    new_password = payload.get("new_password")
    if not uid or not token or not isinstance(new_password, str) or not new_password:
        raise ApiError(400, {"error": "Missing required fields."})
    user = _user_from_uid(db, uid)
    if user is None or not check_user_token(user, str(token), RESET_SALT):
        raise ApiError(400, {"error": "Invalid or expired reset link."})
    problems = password_errors(new_password, user_attributes(user.username, user.email, user.first_name, user.last_name))
    if problems:
        raise ApiError(400, {"error": problems})
    user.password = hash_password(new_password)
    revoke_all_refresh_tokens(db, user)
    db.commit()
    return {"message": "Password updated successfully."}


@router.get("/profile/")
def get_profile(user: User = Depends(get_current_user)):
    return user_json(user)


@router.patch("/profile/")
def update_profile(payload: dict = Body(default={}), user: User = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    if isinstance(payload.get("email"), str):
        email = payload["email"].strip()
        duplicate = db.scalar(select(User.id).where(func.lower(User.email) == email.lower(), User.id != user.id))
        if email and duplicate:
            raise ApiError(400, {"error": "An account with this email address already exists."})
        user.email = email
    for field in ("first_name", "last_name"):
        if isinstance(payload.get(field), str):
            setattr(user, field, payload[field].strip())
    db.commit()
    return {"message": "Profile updated successfully", "user": user_json(user)}


@router.post("/change-password/")
def change_password(payload: dict = Body(default={}), user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    current, new, confirm = (payload.get(k) or "" for k in ("current_password", "new_password", "confirm_password"))
    if not current or not new or not confirm:
        raise ApiError(400, {"error": "All password fields are required."})
    if not verify_password(current, user.password):
        raise ApiError(400, {"error": "Current password is incorrect."})
    if new != confirm:
        raise ApiError(400, {"error": "New password and confirm password do not match."})
    problems = password_errors(new, user_attributes(user.username, user.email, user.first_name, user.last_name))
    if problems:
        raise ApiError(400, {"error": problems})
    user.password = hash_password(new)
    revoke_all_refresh_tokens(db, user)
    db.commit()
    return {"message": "Password changed successfully."}
