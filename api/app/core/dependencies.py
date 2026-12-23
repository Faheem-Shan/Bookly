"""Request dependencies: the current user, staff check and simple rate limiting."""
import time
from collections import defaultdict, deque

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from ..database.connection import get_db
from ..models import User
from ..utils.exceptions import ApiError
from . import config
from .security import TokenError, decode_jwt


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Same rules as Backend/accounts/authentication.py: valid access JWT, active, not blocked."""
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


# ── Rate limiting ────────────────────────────────────────────────────────────
# In-memory sliding window per scope + client IP. Good for a single server process;
# move to Redis when the API runs on several processes.
_hits = defaultdict(deque)


def throttle(scope):
    limit = config.THROTTLE_RATES[scope]

    def check(request: Request):
        if not config.THROTTLE_ENABLED:
            return
        key = (scope, request.client.host if request.client else "unknown")
        now = time.monotonic()
        window = _hits[key]
        while window and now - window[0] > 60:
            window.popleft()
        if len(window) >= limit:
            wait = int(60 - (now - window[0])) + 1
            raise ApiError(429, {"detail": f"Request was throttled. Expected available in {wait} seconds."})
        window.append(now)

    return check
