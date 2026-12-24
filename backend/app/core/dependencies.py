"""Request dependencies: the current user, staff check and simple rate limiting."""
from datetime import datetime, timedelta, timezone

from fastapi import Depends, Request
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from ..database.connection import SessionLocal, get_db
from ..models import RateLimitHit, User
from ..utils.exceptions import ApiError
from . import config
from .security import TokenError, decode_jwt


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Valid access JWT, active user, not blocked (blocked users lose access immediately)."""
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        raise ApiError(401, {"detail": "Authentication credentials were not provided."})
    try:
        payload = decode_jwt(header.removeprefix("Bearer ").strip(), "access")
    except TokenError:
        raise ApiError(401, {"detail": "Given token not valid for any token type", "code": "token_not_valid"})

    user = db.get(User, int(payload["user_id"]))
    if user is None:
        raise ApiError(401, {"detail": "User not found", "code": "user_not_found"})
    if not user.is_active:
        raise ApiError(401, {"detail": "User is inactive", "code": "user_inactive"})
    if user.is_blocked:
        raise ApiError(401, {"detail": "Your account is blocked. Contact support.", "code": "user_blocked"})
    user.mfa_verified = bool(payload.get("mfa"))  # signed in with a two-factor code
    return user


def get_optional_user(request: Request, db: Session = Depends(get_db)):
    """Public endpoints: anonymous is fine, but a bad token is still a 401 (as in DRF)."""
    if not request.headers.get("Authorization"):
        return None
    return get_current_user(request, db)


async def read_payload(request: Request):
    """JSON or multipart body as a plain dict (file uploads stay UploadFile objects)."""
    if request.headers.get("content-type", "").startswith(("multipart/form-data", "application/x-www-form-urlencoded")):
        form = await request.form()
        return dict(form)
    try:
        body = await request.json()
    except ValueError:
        return {}
    return body if isinstance(body, dict) else {}


def require_staff(user):
    """Same as DRF's IsAdminUser for a user that may be None (public endpoints)."""
    if user is None:
        raise ApiError(401, {"detail": "Authentication credentials were not provided."})
    if not user.is_staff:
        raise ApiError(403, {"detail": "You do not have permission to perform this action."})
    # 2FA is required for admins: the token must come from a login that checked the code
    if not getattr(user, "mfa_verified", False):
        raise ApiError(403, {"detail": "Two-factor authentication is required for admin access.",
                             "code": "two_factor_required"})


# ── Rate limiting ────────────────────────────────────────────────────────────
def throttle(scope):
    """Sliding one-minute window per scope + client IP, stored in the database so the limit holds
    across every API process. A per-key advisory lock makes simultaneous requests count exactly."""
    limit = config.THROTTLE_RATES[scope]

    def check(request: Request):
        if not config.THROTTLE_ENABLED:
            return
        key = f"{scope}:{request.client.host if request.client else 'unknown'}"
        now = datetime.now(timezone.utc)
        with SessionLocal() as db:  # its own short transaction, separate from the request's session
            db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": key})
            db.execute(delete(RateLimitHit).where(RateLimitHit.hit_at < now - timedelta(seconds=60)))
            hits = db.scalars(select(RateLimitHit.hit_at).where(RateLimitHit.key == key).order_by(RateLimitHit.hit_at)).all()
            if len(hits) >= limit:
                db.commit()
                wait = int(60 - (now - hits[0]).total_seconds()) + 1
                raise ApiError(429, {"detail": f"Request was throttled. Expected available in {wait} seconds."})
            db.add(RateLimitHit(key=key, hit_at=now))
            db.commit()

    return check
