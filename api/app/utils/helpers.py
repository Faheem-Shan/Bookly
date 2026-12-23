"""Small formatting helpers shared by the schemas (output matches Django REST framework)."""
from datetime import timezone

from ..core import config


def iso(value):
    """Datetime as DRF renders it: ISO 8601 in UTC with a trailing Z."""
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def money(value):
    """Decimal as DRF renders DecimalField: a string with 2 decimals ("350.00")."""
    return None if value is None else f"{value:.2f}"


def media_url(request, path):
    """URL of an uploaded file, like DRF's ImageField: absolute when a request is given
    (views with request context), relative "/media/..." otherwise (cart, wishlist, orders)."""
    if not path:
        return None
    relative = config.MEDIA_URL + path
    return str(request.base_url).rstrip("/") + relative if request is not None else relative
