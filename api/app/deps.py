"""Request dependencies: the current user and simple rate limiting."""
import time
from collections import defaultdict, deque

from fastapi import Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from . import config
from .db import get_db
from .models import User
from .security import TokenError, decode_jwt


class ApiError(Exception):
    """Raised anywhere in a request; rendered as JSON with the given status (see main.py)."""

    def __init__(self, status_code, body):
        self.status_code = status_code
        self.body = body


def error_response(exc: ApiError):
    return JSONResponse(status_code=exc.status_code, content=exc.body)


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
