"""One error type for the whole API, rendered as JSON (see main.py)."""
from fastapi.responses import JSONResponse


class ApiError(Exception):
    """Raise anywhere in a request: becomes a JSON response with this status and body."""

    def __init__(self, status_code, body):
        self.status_code = status_code
        self.body = body


def error_response(exc: ApiError):
    return JSONResponse(status_code=exc.status_code, content=exc.body)
