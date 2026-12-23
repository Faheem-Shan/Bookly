"""FastAPI application. Run: uvicorn app.main:app --reload --port 8001 (from api/).

Layers: routers/ (HTTP endpoints) -> services/ (business rules) -> models/ (tables),
with schemas/ shaping input and output, core/ for config/security/dependencies,
database/ for the connection and utils/ for shared helpers.
"""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .core import config
from .routers import admin, ai, auth, books, cart, orders, payments, wishlist
from .utils.exceptions import ApiError, error_response

app = FastAPI(title="Bookly API", version="0.1.0")

if config.CORS_ALLOWED_ORIGINS or config.DEBUG:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.CORS_ALLOWED_ORIGINS or ["*"],  # "*" only when DEBUG and none configured
        allow_methods=["*"],
        allow_headers=["*"],
    )


@app.exception_handler(ApiError)
def handle_api_error(request: Request, exc: ApiError):
    return error_response(exc)


@app.exception_handler(RequestValidationError)
def handle_bad_body(request: Request, exc: RequestValidationError):
    # Keep DRF's 400 (FastAPI's default is 422 with a different shape)
    return JSONResponse(status_code=400, content={"detail": "Invalid request body."})


for router in (auth.router, books.router, ai.router, cart.router, wishlist.router, orders.router, payments.router, admin.router):
    app.include_router(router)

# Book covers (same folder as Django's MEDIA_ROOT)
app.mount(config.MEDIA_URL.rstrip("/"), StaticFiles(directory=config.MEDIA_ROOT, check_dir=False), name="media")
