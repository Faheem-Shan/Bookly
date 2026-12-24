"""M02 business rules: catalogue queries, filters, validation, image upload, stock actions.

Same behaviour as the former Django products app.
"""
import re
import secrets
import string
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from io import BytesIO
from pathlib import Path
from urllib.parse import urlencode

from PIL import Image, UnidentifiedImageError
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import selectinload

from ..core import config
from ..models import Category, Product
from ..models.book import LANGUAGES
from ..schemas.book import REQUIRED, boolean_field, decimal_field, integer_field
from ..utils.exceptions import ApiError

EFFECTIVE_PRICE = func.coalesce(Product.offer_price, Product.price)


COVER_MAX_PX = 1200  # covers are shown at most a few hundred pixels wide
COVER_KEEP_BYTES = 500 * 1024  # smaller uploads are saved exactly as uploaded


def _shrink_cover(data, name):
    """Large covers are resized to COVER_MAX_PX on the long side and saved as JPEG, so every
    visitor downloads a light file. Returns (bytes, file name)."""
    with Image.open(BytesIO(data)) as image:
        if max(image.size) <= COVER_MAX_PX and len(data) <= COVER_KEEP_BYTES:
            return data, name
        image = image.convert("RGB")
        image.thumbnail((COVER_MAX_PX, COVER_MAX_PX), Image.LANCZOS)
        out = BytesIO()
        image.save(out, "JPEG", quality=85, optimize=True, progressive=True)
    return out.getvalue(), f"{Path(name).stem}.jpg"


def _save_image(upload, errors):
    """Validate with Pillow (as Django's ImageField does), shrink large covers and save under MEDIA_ROOT/products/."""
    max_bytes = config.MAX_UPLOAD_MB * 1024 * 1024
    data = upload.file.read(max_bytes + 1)  # never read more than the limit into memory
    if len(data) > max_bytes:
        errors["image"] = [f"The image must be {config.MAX_UPLOAD_MB} MB or smaller."]
        return None
    try:
        Image.open(BytesIO(data)).verify()
    except (UnidentifiedImageError, OSError, SyntaxError):
        errors["image"] = ["Upload a valid image. The file you uploaded was either not an image or a corrupted image."]
        return None
    name = re.sub(r"(?u)[^-\w.]", "", Path(upload.filename or "upload").name.strip().replace(" ", "_")) or "upload"
    data, name = _shrink_cover(data, name)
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
        fields["price"] = decimal_field(payload["price"], errors, "price")
    elif not partial:
        errors["price"] = [REQUIRED]
    if "offer_price" in payload:
        fields["offer_price"] = decimal_field(payload["offer_price"], errors, "offer_price", allow_null=True)
    if "stock" in payload:
        fields["stock"] = integer_field(payload["stock"], errors, "stock")
    if "popular" in payload:
        fields["popular"] = boolean_field(payload["popular"], errors, "popular")
    if "language" in payload:
        if payload["language"] in LANGUAGES:
            fields["language"] = payload["language"]
        else:
            errors["language"] = [f'"{payload["language"]}" is not a valid choice.']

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
    if price is not None and price <= 0:
        raise ApiError(400, {"price": ["Price must be greater than 0."]})
    if offer is not None and offer < 0:
        raise ApiError(400, {"offer_price": ["Offer price cannot be negative."]})
    if offer is not None and price is not None and offer > price:
        raise ApiError(400, {"offer_price": ["Offer price cannot be higher than the regular price."]})
    return fields


def active_products():
    return select(Product).options(selectinload(Product.category)).where(Product.is_deleted.is_(False))


def get_active_product(db, product_id):
    product = db.scalar(active_products().where(Product.id == product_id))
    if product is None:
        raise ApiError(404, {"detail": "No Product matches the given query."})
    return product


def filtered(query, params):
    """The filters and sort of ProductViewSet.get_queryset()."""
    search = params.get("search")
    if search:
        query = query.where(or_(Product.title.icontains(search), Product.author.icontains(search)))

    category = params.get("category")
    if category and category != "All":
        query = query.join(Category).where(func.lower(Category.name) == category.lower())

    language = params.get("language")
    if language and language != "All":
        query = query.where(func.lower(Product.language) == language.lower())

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


# ── Actions used by routers/books.py ─────────────────────────────────────────

def all_categories(db):
    return db.scalars(select(Category).order_by(Category.name)).all()


def category_book_stats(db):
    """{category_id: (book count, cover)} in two queries, for the home page tiles.

    The count is the same set of books the shop lists for that category (every book not deleted,
    sold out or not), so the tile and the shop page agree. The cover prefers the newest in-stock
    book, then the newest book with an image. Categories without books are absent."""
    listed = Product.is_deleted.is_(False)
    counts = dict(db.execute(select(Product.category_id, func.count()).where(listed)
                             .group_by(Product.category_id)).all())
    # DISTINCT ON (PostgreSQL): one cover per category, in-stock books first, newest first
    covers = dict(db.execute(select(Product.category_id, Product.image).where(listed, Product.image.is_not(None))
                             .ext(distinct_on(Product.category_id))
                             .order_by(Product.category_id, (Product.stock > 0).desc(), Product.id.desc())).all())
    return {category_id: (count, covers.get(category_id)) for category_id, count in counts.items()}


def get_category(db, category_id):
    category = db.get(Category, category_id)
    if category is None:
        raise ApiError(404, {"detail": "No Category matches the given query."})
    return category


def product_page(db, request):
    """One DRF-style page: {count, next, previous, results (Product objects)}; 404 for a bad page."""
    query = filtered(active_products(), request.query_params)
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
        "results": items,
    }


def in_stock_books_of_category(db, category_name):
    return db.scalars(active_products().join(Category)
                      .where(func.lower(Category.name) == category_name.lower(), Product.stock > 0)
                      .order_by(Product.id.desc())).all()


def create_product(db, payload):
    fields = validated_product_fields(payload, db, partial=False)
    fields.setdefault("stock", 0)
    fields.setdefault("popular", False)
    product = Product(**fields, is_deleted=False, created_at=datetime.now(timezone.utc))
    db.add(product)
    db.commit()
    return get_active_product(db, product.id)


def update_product(db, product_id, payload, partial):
    product = get_active_product(db, product_id)
    for name, value in validated_product_fields(payload, db, partial=partial, current=product).items():
        setattr(product, name, value)
    db.commit()
    db.refresh(product)
    return product


def soft_delete_product(db, product_id):
    """The row stays so order history keeps its links."""
    product = get_active_product(db, product_id)
    product.is_deleted = True
    db.commit()


def toggle_stock(db, product_id):
    product = get_active_product(db, product_id)
    product.stock = 0 if product.stock > 0 else 10
    db.commit()
    return product


def set_stock(db, product_id, quantity):
    product = get_active_product(db, product_id)
    if quantity is None or not str(quantity).isdigit():
        raise ApiError(400, {"error": "quantity must be a non-negative integer"})
    product.stock = int(quantity)
    db.commit()
    return product

