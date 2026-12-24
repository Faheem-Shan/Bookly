"""Settings, read once from environment variables (loaded from this folder's .env)."""
import os
from pathlib import Path

from dotenv import load_dotenv

API_DIR = Path(__file__).resolve().parents[2]  # api/
load_dotenv(API_DIR / ".env")


def _list(name, default=""):
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


SECRET_KEY = os.getenv("SECRET_KEY", "")
DATABASE_URL = os.getenv("DATABASE_URL", "")
DEBUG = os.getenv("DEBUG", "False") == "True"

if not SECRET_KEY or not DATABASE_URL:
    raise RuntimeError("SECRET_KEY and DATABASE_URL must be set (see .env.example).")
# The key signs every login token: a short one could be guessed, letting anyone forge logins
if not DEBUG and len(SECRET_KEY) < 50:
    raise RuntimeError("SECRET_KEY must be at least 50 characters when DEBUG=False. "
                       'Generate one: python -c "import secrets; print(secrets.token_urlsafe(64))"')

# JWT: HS256 with simplejwt-compatible claims (tokens issued before the switch-over stay valid)
ACCESS_TOKEN_MINUTES = 60
REFRESH_TOKEN_DAYS = 7

# Django's PBKDF2 default for new password hashes (existing hashes keep their own count)
PASSWORD_ITERATIONS = int(os.getenv("PASSWORD_ITERATIONS", "1200000"))
PASSWORD_RESET_TIMEOUT = 259200  # seconds (3 days), same as Django's default

FRONTEND_BASE_URL = os.getenv("FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
CORS_ALLOWED_ORIGINS = _list("CORS_ALLOWED_ORIGINS")
# Production hardening (see docs/DEPLOYMENT.md)
ALLOWED_HOSTS = _list("ALLOWED_HOSTS")  # e.g. api.example.com; empty = any host (development)
SECURE_HSTS = os.getenv("SECURE_HSTS", "False") == "True"  # only when the API is served over HTTPS
API_DOCS = os.getenv("API_DOCS", str(DEBUG)) == "True"  # /docs and /redoc; off in production by default

# Email: "smtp" sends through Gmail SMTP, "console" prints, "file" writes to EMAIL_FILE_PATH,
# "memory" keeps them for tests
EMAIL_BACKEND = os.getenv("EMAIL_BACKEND", "smtp")
EMAIL_FILE_PATH = Path(os.getenv("EMAIL_FILE_PATH", str(API_DIR / "sent-emails")))
EMAIL_HOST = "smtp.gmail.com"
EMAIL_PORT = 587
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
# Failed sends stay in the email_outbox table and are retried by a loop inside the API process
EMAIL_RETRY_WORKER = os.getenv("EMAIL_RETRY_WORKER", "True") == "True"  # tests turn it off
EMAIL_RETRY_INTERVAL_SECONDS = int(os.getenv("EMAIL_RETRY_INTERVAL_SECONDS", "60"))

# Requests per minute per client IP, counted in the database (shared by all API processes).
# Behind a proxy, run uvicorn with --proxy-headers so the client IP is the visitor's, not the proxy's.
# Set THROTTLE_ENABLED=False in tests
THROTTLE_ENABLED = os.getenv("THROTTLE_ENABLED", "True") == "True"
THROTTLE_RATES = {"auth": 10, "username_check": 30, "ai": 20}

# Uploaded book covers, served at /media/
MEDIA_ROOT = Path(os.getenv("MEDIA_ROOT", str(API_DIR / "media")))
MEDIA_URL = "/media/"
MAX_UPLOAD_MB = 5  # largest accepted cover image (the admin form says the same)

PAGE_SIZE = 8  # same as Django REST framework's PAGE_SIZE

# Razorpay (test keys locally); the same variables Django uses
RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID", "")
RAZORPAY_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET", "")
# Secret set on the webhook in the Razorpay dashboard (Settings → Webhooks); not the API key secret
RAZORPAY_WEBHOOK_SECRET = os.getenv("RAZORPAY_WEBHOOK_SECRET", "")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
