"""FastAPI application. Run: uvicorn app.main:app --reload (from backend/; port 8000).

Layers: routers/ (HTTP endpoints) -> services/ (business rules) -> models/ (tables),
with schemas/ shaping input and output, core/ for config/security/dependencies,
database/ for the connection and utils/ for shared helpers.
"""
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .core import config
from .routers import admin, ai, auth, books, cart, orders, payments, wishlist
from .services import email_service
from .utils.exceptions import ApiError, error_response

logger = logging.getLogger(__name__)


async def retry_emails_forever():
    """Every minute, resend queued emails whose earlier attempt failed (see email_service)."""
    while True:
        await asyncio.sleep(config.EMAIL_RETRY_INTERVAL_SECONDS)
        try:
            await run_in_threadpool(email_service.deliver_due)
        except Exception:
            logger.exception("Email retry loop failed; it will try again next round")


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(retry_emails_forever()) if config.EMAIL_RETRY_WORKER else None
    yield
    if task:
        task.cancel()


# The interactive API docs are for development; in production they are off unless API_DOCS=True
DOCS_PATHS = ("/docs", "/redoc", "/openapi.json")
app = FastAPI(title="Bookly API", version="0.1.0", lifespan=lifespan,
              docs_url="/docs" if config.API_DOCS else None,
              redoc_url="/redoc" if config.API_DOCS else None,
              openapi_url="/openapi.json" if config.API_DOCS else None)

if config.CORS_ALLOWED_ORIGINS or config.DEBUG:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.CORS_ALLOWED_ORIGINS or ["*"],  # "*" only when DEBUG and none configured
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
else:
    logger.warning("CORS_ALLOWED_ORIGINS is empty: browsers on other origins (the frontend) can't call the API.")

if config.ALLOWED_HOSTS:
    # Requests for any other Host header get a 400 (blocks host-header tricks)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=config.ALLOWED_HOSTS)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"  # browsers must not guess file types
    response.headers["X-Frame-Options"] = "DENY"  # no API response may be framed
    response.headers["Referrer-Policy"] = "same-origin"
    if not request.url.path.startswith(DOCS_PATHS):  # the docs page loads its own scripts
        # JSON and images only: nothing returned by the API may run scripts or load anything
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    if config.SECURE_HSTS:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.exception_handler(ApiError)
def handle_api_error(request: Request, exc: ApiError):
    return error_response(exc)


@app.exception_handler(RequestValidationError)
def handle_bad_body(request: Request, exc: RequestValidationError):
    # Keep DRF's 400 (FastAPI's default is 422 with a different shape)
    return JSONResponse(status_code=400, content={"detail": "Invalid request body."})


for router in (auth.router, books.router, ai.router, cart.router, wishlist.router, orders.router, payments.router, admin.router):
    app.include_router(router)

# Uploaded book covers
app.mount(config.MEDIA_URL.rstrip("/"), StaticFiles(directory=config.MEDIA_ROOT, check_dir=False), name="media")
