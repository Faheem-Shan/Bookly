"""Settings, read once from environment variables.

`api/.env` is loaded first. Values it does not define fall back to `Backend/.env`, so
SECRET_KEY and DATABASE_URL are the SAME as Django's while both backends run side by
side. That is what lets a token issued by one backend be accepted by the other.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

API_DIR = Path(__file__).resolve().parents[2]  # api/
load_dotenv(API_DIR / ".env")
load_dotenv(API_DIR.parent / "Backend" / ".env")  # does not override values already set


def _list(name, default=""):
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


SECRET_KEY = os.getenv("SECRET_KEY", "")
DATABASE_URL = os.getenv("DATABASE_URL", "")
DEBUG = os.getenv("DEBUG", "False") == "True"

if not SECRET_KEY or not DATABASE_URL:
    raise RuntimeError("SECRET_KEY and DATABASE_URL must be set (api/.env or Backend/.env).")

# JWT: same algorithm, claims and lifetimes as djangorestframework-simplejwt in Backend/
ACCESS_TOKEN_MINUTES = 60
REFRESH_TOKEN_DAYS = 7

# Django's PBKDF2 default for new password hashes (existing hashes keep their own count)
PASSWORD_ITERATIONS = int(os.getenv("PASSWORD_ITERATIONS", "1200000"))
PASSWORD_RESET_TIMEOUT = 259200  # seconds (3 days), same as Django's default

FRONTEND_BASE_URL = os.getenv("FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
CORS_ALLOWED_ORIGINS = _list("CORS_ALLOWED_ORIGINS")

# Email: "smtp" sends through Gmail SMTP, "console" prints, "memory" keeps them for tests
EMAIL_BACKEND = os.getenv("EMAIL_BACKEND", "smtp")
EMAIL_HOST = "smtp.gmail.com"
EMAIL_PORT = 587
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")

# Requests per minute per client IP; set THROTTLE_ENABLED=False in tests
THROTTLE_ENABLED = os.getenv("THROTTLE_ENABLED", "True") == "True"
THROTTLE_RATES = {"auth": 10, "username_check": 30, "ai": 20}

# Uploaded book covers: the same folder Django uses, served at /media/
MEDIA_ROOT = Path(os.getenv("MEDIA_ROOT", str(API_DIR.parent / "Backend" / "media")))
MEDIA_URL = "/media/"

PAGE_SIZE = 8  # same as Django REST framework's PAGE_SIZE

# Razorpay (test keys locally); the same variables Django uses
RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID", "")
RAZORPAY_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET", "")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
