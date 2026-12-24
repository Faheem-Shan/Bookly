"""Two-factor login for admins: authenticator app codes (TOTP) and one-time recovery codes.

Flow: setup() makes a new secret and its QR code -> enable(code) confirms it and returns recovery
codes -> at login, an admin with 2FA gets a short-lived ticket and verify(ticket, code) issues the
tokens. Each authenticator code works once (totp_last_step); each recovery code works once.
"""
import hashlib
import hmac
import io
import json
import secrets
import time
from datetime import datetime, timedelta, timezone

import jwt
import pyotp
import segno

from ..core import config
from ..models import User
from ..utils.exceptions import ApiError
from . import auth_service

ISSUER = "Bookly Admin"
TICKET_MINUTES = 5
RECOVERY_CODE_COUNT = 8


def _profile(user, db=None):
    """The admin's profile; with db, re-read and row-locked so two requests can't use one code twice."""
    if not user.is_staff or user.profile is None:
        raise ApiError(403, {"detail": "Two-factor authentication is only for admin accounts."})
    if db is not None:
        db.refresh(user.profile, with_for_update=True)
    return user.profile


# ── Codes ────────────────────────────────────────────────────────────────────

def _matching_step(secret, code, last_step):
    """The 30-second step the code belongs to (now, or one step either side), or None.
    Steps at or before last_step are refused, so a code can't be used twice."""
    code = (code or "").strip().replace(" ", "")
    if not (code.isdigit() and len(code) == 6):
        return None
    totp, now_step = pyotp.TOTP(secret), int(time.time()) // 30
    for step in (now_step - 1, now_step, now_step + 1):
        if (last_step is None or step > last_step) and hmac.compare_digest(totp.at(step * 30), code):
            return step
    return None


def _hash_recovery(code):
    normalized = code.strip().lower().replace("-", "").replace(" ", "")
    return hmac.new(config.SECRET_KEY.encode(), normalized.encode(), hashlib.sha256).hexdigest()


def _new_recovery_codes(profile):
    codes = [f"{secrets.token_hex(4)}-{secrets.token_hex(4)}" for _ in range(RECOVERY_CODE_COUNT)]
    profile.recovery_codes = json.dumps([_hash_recovery(c) for c in codes])
    return codes


def _use_recovery_code(profile, code):
    hashes = json.loads(profile.recovery_codes or "[]")
    digest = _hash_recovery(code or "")
    match = next((h for h in hashes if hmac.compare_digest(h, digest)), None)
    if match is None:
        return False
    hashes.remove(match)
    profile.recovery_codes = json.dumps(hashes)
    return True


def _check_code(profile, code):
    """An authenticator code or a recovery code for an admin who has 2FA on. Marks it used."""
    step = _matching_step(profile.totp_secret, code, profile.totp_last_step)
    if step is not None:
        profile.totp_last_step = step
        return True
    return _use_recovery_code(profile, code)


# ── Setup ────────────────────────────────────────────────────────────────────

def status(user):
    profile = _profile(user)
    return {"enabled": profile.totp_enabled,
            "recovery_codes_left": len(json.loads(profile.recovery_codes or "[]")) if profile.totp_enabled else 0}


def setup(db, user, code=None):
    """Start (or restart, e.g. on a new phone) the setup: a new secret waits for its first code.
    If 2FA is already on, a current code or recovery code is needed first."""
    profile = _profile(user, db)
    if profile.totp_enabled and not _check_code(profile, code):
        db.commit()  # keep a used recovery code used
        raise ApiError(400, {"code": ["Enter a current code from your authenticator app or a recovery code."]})
    profile.totp_pending_secret = pyotp.random_base32()
    db.commit()
    uri = pyotp.TOTP(profile.totp_pending_secret).provisioning_uri(name=user.username, issuer_name=ISSUER)
    svg = io.BytesIO()
    segno.make(uri, error="m").save(svg, kind="svg", scale=5, border=2, dark="#111827", xmldecl=False)
    return {"secret": profile.totp_pending_secret, "otpauth_url": uri, "qr_svg": svg.getvalue().decode()}


def enable(db, user, code):
    """Confirm the pending secret with its first code. Returns (recovery codes, access, refresh)."""
    profile = _profile(user, db)
    if not profile.totp_pending_secret:
        raise ApiError(400, {"error": "Start the setup first."})
    step = _matching_step(profile.totp_pending_secret, code, None)
    if step is None:
        raise ApiError(400, {"code": ["That code is not right. Check the time on your phone and try again."]})
    profile.totp_secret, profile.totp_pending_secret = profile.totp_pending_secret, None
    profile.totp_enabled, profile.totp_last_step = True, step
    codes = _new_recovery_codes(profile)
    access, refresh = auth_service.issue_tokens(db, user, mfa=True)  # this session now counts as 2FA-checked
    db.commit()
    return codes, access, refresh


def regenerate_recovery_codes(db, user, code):
    profile = _profile(user, db)
    if not profile.totp_enabled or not _check_code(profile, code):
        db.commit()
        raise ApiError(400, {"code": ["Enter a current code from your authenticator app or a recovery code."]})
    codes = _new_recovery_codes(profile)
    db.commit()
    return codes


# ── Login ────────────────────────────────────────────────────────────────────

def make_ticket(user):
    """Proof that the password was right, valid for a few minutes; it is not a login."""
    now = datetime.now(timezone.utc)
    payload = {"token_type": "2fa", "user_id": str(user.id), "iat": int(now.timestamp()),
               "exp": int((now + timedelta(minutes=TICKET_MINUTES)).timestamp())}
    return jwt.encode(payload, config.SECRET_KEY, algorithm="HS256")


def verify(db, ticket, code):
    """Second login step. Returns (user, access, refresh) with the 2FA mark."""
    try:
        payload = jwt.decode(ticket or "", config.SECRET_KEY, algorithms=["HS256"])
        if payload.get("token_type") != "2fa":
            raise jwt.InvalidTokenError
    except jwt.PyJWTError:
        raise ApiError(401, {"success": False, "message": "Your sign-in timed out. Please log in again."})
    user = db.get(User, int(payload["user_id"]))
    if user is None or not user.is_active or user.is_blocked or not (user.profile and user.profile.totp_enabled):
        raise ApiError(401, {"success": False, "message": "Please log in again."})
    _profile(user, db)  # lock the row while the code is checked and marked used
    if not _check_code(user.profile, code):
        db.commit()
        raise ApiError(400, {"success": False, "message": "That code is not right. Try the current code from your app."})
    access, refresh = auth_service.issue_tokens(db, user, mfa=True)
    db.commit()
    return user, access, refresh
