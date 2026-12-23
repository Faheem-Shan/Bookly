"""FastAPI application. Run: uvicorn app.main:app --reload --port 8001 (from api/)."""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import assistant, auth, catalogue, config, orders, shopping
from .deps import ApiError, error_response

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


app.include_router(auth.router)
app.include_router(catalogue.router)
app.include_router(assistant.router)
app.include_router(shopping.cart_router)
app.include_router(shopping.wishlist_router)
app.include_router(orders.router)

# Book covers (same folder as Django's MEDIA_ROOT)
app.mount(config.MEDIA_URL.rstrip("/"), StaticFiles(directory=config.MEDIA_ROOT, check_dir=False), name="media")
