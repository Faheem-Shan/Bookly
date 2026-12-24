"""Accounts: reading request fields and the user JSON returned by the API.

Request bodies are read as plain dicts (not Pydantic models) on purpose: the API must
return Django REST framework's exact 400 error shapes, which the React app relies on.
"""
from datetime import timezone


def text(payload, key):
    """A string field, stripped; anything missing or non-string becomes ""."""
    value = payload.get(key)
    return value.strip() if isinstance(value, str) else ""


def raw_text(payload, key):
    """A string field, NOT stripped (passwords); anything else becomes ""."""
    value = payload.get(key)
    return value if isinstance(value, str) else ""


def user_json(user):
    return {
        "id": user.id, "username": user.username, "email": user.email,
        "first_name": user.first_name, "last_name": user.last_name,
        "role": user.role, "is_blocked": user.is_blocked,
        "two_factor_enabled": bool(user.profile and user.profile.totp_enabled),
        "date_joined": user.date_joined.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
    }


def login_json(user, access, refresh):
    data = user_json(user)
    data["role"] = "admin" if user.is_staff else "user"  # same rule as Django's LoginView
    return {"success": True, "access": access, "refresh": refresh, "user": data}
