"""M02 Catalogue: /api/products/*

Same URLs, query parameters, request bodies and response JSON as Backend/products/
(see docs/API.md): public browsing, staff-only writes, soft delete, unpaginated categories.
"""
import re
import secrets
import string
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from io import BytesIO
from pathlib import Path
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Request, Response
from PIL import Image, UnidentifiedImageError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from . import config
from .db import get_db
from .deps import ApiError, get_optional_user
from .models import Category, Product

router = APIRouter(prefix="/api/products", tags=["catalogue"])

REQUIRED = "This field is required."
EFFECTIVE_PRICE = func.coalesce(Product.offer_price, Product.price)


# ── Output ───────────────────────────────────────────────────────────────────

def _iso(value):
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _money(value):
    return None if value is None else f"{value:.2f}"


def media_url(request, path):
    """URL of an uploaded file, like DRF's ImageField: absolute when a request is given
    (views with request context), relative "/media/..." otherwise (cart, wishlist)."""
    if not path:
        return None
    relative = config.MEDIA_URL + path
    return str(request.base_url).rstrip("/") + relative if request is not None else relative


def product_json(request, product):
    return {
        "id": product.id, "title": product.title, "author": product.author,
        "description": product.description, "price": _money(product.price),
        "offer_price": _money(product.offer_price), "stock": product.stock,
        "is_in_stock": product.stock > 0, "popular": product.popular,
        "image": media_url(request, product.image), "category": product.category_id,
        "category_name": product.category.name, "created_at": _iso(product.created_at),
    }


def category_json(category):
    return {"id": category.id, "name": category.name}


# ── Permissions (same as IsAdminOrReadOnly / IsAdminUser in Backend/products/views.py) ─

def require_staff(user):
    if user is None:
        raise ApiError(401, {"detail": "Authentication credentials were not provided."})
    if not user.is_staff:
        raise ApiError(403, {"detail": "You do not have permission to perform this action."})


# ── Input ────────────────────────────────────────────────────────────────────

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


def _decimal(value, errors, field, allow_null=False):
    if value is None or (value == "" and allow_null):
        if allow_null:
            return None
        errors[field] = ["This field may not be null."]
        return None
    try:
        number = Decimal(str(value).strip())
    except InvalidOperation:
        errors[field] = ["A valid number is required."]
        return None
    if not number.is_finite():
        errors[field] = ["A valid number is required."]
        return None
    sign, digits, exponent = number.as_tuple()
    decimals = max(0, -exponent)
    whole = max(0, len(digits) + exponent)
    if decimals > 2:
        errors[field] = ["Ensure that there are no more than 2 decimal places."]
    elif whole > 8:
        errors[field] = ["Ensure that there are no more than 8 digits before the decimal point."]
    return number


def _integer(value, errors, field):
    try:
        number = int(str(value).strip())
    except ValueError:
        errors[field] = ["A valid integer is required."]
        return None
    if number < 0:
        errors[field] = ["Ensure this value is greater than or equal to 0."]
    elif number > 2147483647:
        errors[field] = ["Ensure this value is less than or equal to 2147483647."]
    return number


def _boolean(value, errors, field):
    text = str(value).strip().lower()
    if text in ("true", "1", "yes", "on"):
        return True
    if text in ("false", "0", "no", "off", ""):
        return False
    errors[field] = ["Must be a valid boolean."]
    return None


def _save_image(upload, errors):
    """Validate with Pillow (as Django's ImageField does) and save under MEDIA_ROOT/products/."""
    data = upload.file.read()
    try:
        Image.open(BytesIO(data)).verify()
    except (UnidentifiedImageError, OSError, SyntaxError):
        errors["image"] = ["Upload a valid image. The file you uploaded was either not an image or a corrupted image."]
        return None
    name = re.sub(r"(?u)[^-\w.]", "", Path(upload.filename or "upload").name.strip().replace(" ", "_")) or "upload"
    stem, suffix = Path(name).stem[:60], Path(name).suffix[:10]
    folder = config.MEDIA_ROOT / "products"
    folder.mkdir(parents=True, exist_ok=True)
    candidate = f"{stem}{suffix}"
    while (folder / candidate).exists():  # same collision rule as Django: add a random suffix
        candidate = f"{stem}_{''.join(secrets.choice(string.ascii_letters + string.digits) for _ in range(7))}{suffix}"
    (folder / candidate).write_bytes(data)
    return f"products/{candidate}"


def validated_product_fields(payload, db, partial, current=None):
    """Return a dict of model fields, or raise a 400 with DRF-style field errors."""
    errors, fields = {}, {}

    for name in ("title", "author", "description"):
        if name not in payload:
            if not partial:
                errors[name] = [REQUIRED]
            continue
        value = str(payload[name]).strip() if payload[name] is not None else ""
        if not value:
            errors[name] = ["This field may not be blank."]
        elif name != "description" and len(value) > 200:
            errors[name] = ["Ensure this field has no more than 200 characters."]
        else:
            fields[name] = value

    if "price" in payload:
        fields["price"] = _decimal(payload["price"], errors, "price")
    elif not partial:
        errors["price"] = [REQUIRED]
    if "offer_price" in payload:
        fields["offer_price"] = _decimal(payload["offer_price"], errors, "offer_price", allow_null=True)
    if "stock" in payload:
        fields["stock"] = _integer(payload["stock"], errors, "stock")
    if "popular" in payload:
        fields["popular"] = _boolean(payload["popular"], errors, "popular")

    if "category" in payload:
        raw = payload["category"]
        try:
            category_id = int(str(raw))
        except ValueError:
            errors["category"] = [f"Incorrect type. Expected pk value, received {type(raw).__name__}."]
        else:
            if db.get(Category, category_id) is None:
                errors["category"] = [f'Invalid pk "{category_id}" - object does not exist.']
            else:
                fields["category_id"] = category_id
    elif not partial:
        errors["category"] = [REQUIRED]

    upload = payload.get("image")
    if hasattr(upload, "filename"):
        if not errors:  # don't store a file for a request that will be rejected
            path = _save_image(upload, errors)
            if path:
                fields["image"] = path
    elif upload in ("", None) and "image" in payload:
        fields["image"] = None

    if errors:
        raise ApiError(400, errors)

    price = fields.get("price", current.price if current else None)
    offer = fields.get("offer_price", current.offer_price if current else None)
    if price is not None and price < 0:
        raise ApiError(400, {"price": ["Price cannot be negative."]})
    if offer is not None and offer < 0:
        raise ApiError(400, {"offer_price": ["Offer price cannot be negative."]})
    if offer is not None and price is not None and offer > price:
        raise ApiError(400, {"offer_price": ["Offer price cannot be higher than the regular price."]})
    return fields


# ── Queries ──────────────────────────────────────────────────────────────────

def _active_products():
    return select(Product).options(selectinload(Product.category)).where(Product.is_deleted.is_(False))


def _get_active_product(db, product_id):
    product = db.scalar(_active_products().where(Product.id == product_id))
    if product is None:
        raise ApiError(404, {"detail": "No Product matches the given query."})
    return product


def _filtered(query, params):
    """The filters and sort of ProductViewSet.get_queryset()."""
    search = params.get("search")
    if search:
        query = query.where(or_(Product.title.icontains(search), Product.author.icontains(search)))

    category = params.get("category")
    if category and category != "All":
        query = query.join(Category).where(func.lower(Category.name) == category.lower())

    author = params.get("author")
    if author:
        query = query.where(Product.author.icontains(author.strip()))

    for parameter, compare in (("min_price", EFFECTIVE_PRICE.__ge__), ("max_price", EFFECTIVE_PRICE.__le__)):
        raw = params.get(parameter)
        if raw:
            try:
                price = Decimal(raw)
            except InvalidOperation:
                raise ApiError(400, {parameter: "Must be a valid number."})
            if price < 0:
                raise ApiError(400, {parameter: "Must be non-negative."})
            query = query.where(compare(price))

    in_stock = params.get("in_stock")
    if in_stock:
        if in_stock.lower() == "true":
            query = query.where(Product.stock > 0)
        elif in_stock.lower() == "false":
            query = query.where(Product.stock == 0)
        else:
            raise ApiError(400, {"in_stock": "Must be true or false."})

    if params.get("popular") == "true":
        query = query.where(Product.popular.is_(True))

    sort = params.get("sort")
    if sort in ("price-asc", "cheapest"):
        return query.order_by(EFFECTIVE_PRICE, Product.id)
    if sort in ("price-desc", "most-expensive"):
        return query.order_by(EFFECTIVE_PRICE.desc(), Product.id)
    return query.order_by(Product.id.desc())


def _page_url(request, page):
    """next/previous link; query parameters sorted alphabetically, exactly like DRF."""
    params = [(k, v) for k, v in request.query_params.multi_items() if k != "page"]
    if page != 1:
        params.append(("page", str(page)))
    return str(request.url.replace(query=urlencode(sorted(params))))


# ── Endpoints ────────────────────────────────────────────────────────────────

@router.get("/categories/")
def list_categories(db: Session = Depends(get_db), user=Depends(get_optional_user)):
    return [category_json(c) for c in db.scalars(select(Category).order_by(Category.name))]


@router.get("/categories/{category_id}/")
def get_category(category_id: int, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    category = db.get(Category, category_id)
    if category is None:
        raise ApiError(404, {"detail": "No Category matches the given query."})
    return category_json(category)


@router.get("/category/{category_name}/")
def category_products(category_name: str, request: Request, db: Session = Depends(get_db),
                      user=Depends(get_optional_user)):
    query = (_active_products().join(Category)
             .where(func.lower(Category.name) == category_name.lower(), Product.stock > 0)
             .order_by(Product.id.desc()))
    return [product_json(request, p) for p in db.scalars(query)]


@router.get("/")
def list_products(request: Request, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    query = _filtered(_active_products(), request.query_params)
    count = db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))

    raw_page = request.query_params.get("page", "1")
    pages = max(1, -(-count // config.PAGE_SIZE))
    if not raw_page.isdigit() or not 1 <= int(raw_page) <= pages:
        raise ApiError(404, {"detail": "Invalid page."})
    page = int(raw_page)

    items = db.scalars(query.offset((page - 1) * config.PAGE_SIZE).limit(config.PAGE_SIZE)).all()
    return {
        "count": count,
        "next": _page_url(request, page + 1) if page < pages else None,
        "previous": _page_url(request, page - 1) if page > 1 else None,
        "results": [product_json(request, p) for p in items],
    }


@router.post("/", status_code=201)
def create_product(request: Request, payload: dict = Depends(read_payload), db: Session = Depends(get_db),
                   user=Depends(get_optional_user)):
    require_staff(user)
    fields = validated_product_fields(payload, db, partial=False)
    fields.setdefault("stock", 0)
    fields.setdefault("popular", False)
    product = Product(**fields, is_deleted=False, created_at=datetime.now(timezone.utc))
    db.add(product)
    db.commit()
    return product_json(request, _get_active_product(db, product.id))


@router.get("/{product_id}/")
def get_product(product_id: int, request: Request, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    return product_json(request, _get_active_product(db, product_id))


def _update(product_id, request, payload, db, user, partial):
    require_staff(user)
    product = _get_active_product(db, product_id)
    for name, value in validated_product_fields(payload, db, partial=partial, current=product).items():
        setattr(product, name, value)
    db.commit()
    db.refresh(product)
    return product_json(request, product)


@router.put("/{product_id}/")
def replace_product(product_id: int, request: Request, payload: dict = Depends(read_payload),
                    db: Session = Depends(get_db), user=Depends(get_optional_user)):
    return _update(product_id, request, payload, db, user, partial=False)


@router.patch("/{product_id}/")
def update_product(product_id: int, request: Request, payload: dict = Depends(read_payload),
                   db: Session = Depends(get_db), user=Depends(get_optional_user)):
    return _update(product_id, request, payload, db, user, partial=True)


@router.delete("/{product_id}/", status_code=204)
def delete_product(product_id: int, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    """Soft delete: the row stays so order history keeps its links."""
    require_staff(user)
    product = _get_active_product(db, product_id)
    product.is_deleted = True
    db.commit()
    return Response(status_code=204)


@router.patch("/{product_id}/toggle-stock/")
def toggle_stock(product_id: int, db: Session = Depends(get_db), user=Depends(get_optional_user)):
    require_staff(user)
    product = _get_active_product(db, product_id)
    product.stock = 0 if product.stock > 0 else 10
    db.commit()
    return {"success": True, "stock": product.stock, "is_in_stock": product.stock > 0}


@router.patch("/{product_id}/set-stock/")
def set_stock(product_id: int, payload: dict = Depends(read_payload), db: Session = Depends(get_db),
              user=Depends(get_optional_user)):
    require_staff(user)
    product = _get_active_product(db, product_id)
    quantity = payload.get("quantity")
    if quantity is None or not str(quantity).isdigit():
        raise ApiError(400, {"error": "quantity must be a non-negative integer"})
    product.stock = int(quantity)
    db.commit()
    return {"success": True, "stock": product.stock}
