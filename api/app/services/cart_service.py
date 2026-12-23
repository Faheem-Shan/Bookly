"""M03 business rules: cart and wishlist (same as Backend/cart/views.py and Backend/wishlist/views.py).

Quantities are capped at 20 and at stock, soft-deleted books are refused, invalid ids are 400.
"""
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import selectinload

from ..models import Cart, CartItem, Product, Wishlist, wishlist_products
from ..utils.exceptions import ApiError

MAX_CART_QUANTITY = 20


def product_id_or_400(raw):
    """Positive int product id. (A non-numeric id used to reach the ORM and cause a 500.)"""
    try:
        product_id = int(raw)
    except (TypeError, ValueError):
        product_id = 0
    if product_id <= 0:
        raise ApiError(400, {"error": "A valid product_id is required."})
    return product_id


def _get_or_create(db, model, user_id, **defaults):
    """Race-safe get-or-create on the unique user_id column."""
    db.execute(pg_insert(model).values(user_id=user_id, **defaults).on_conflict_do_nothing(index_elements=["user_id"]))
    return db.scalar(select(model).where(model.user_id == user_id))


def _active_product(db, product_id, for_update=False):
    query = select(Product).where(Product.id == product_id, Product.is_deleted.is_(False))
    product = db.scalar(query.with_for_update() if for_update else query)
    if product is None:
        raise ApiError(404, {"detail": "No Product matches the given query."})
    return product


# ── Cart ─────────────────────────────────────────────────────────────────────

def get_cart(db, user):
    cart = _get_or_create(db, Cart, user.id, created_at=datetime.now(timezone.utc))
    db.commit()
    return db.scalar(select(Cart).options(selectinload(Cart.items).selectinload(CartItem.product)).where(Cart.id == cart.id))


def add_to_cart(db, user, payload):
    """Returns the success message (Django's wording) or raises a 400/404."""
    product_id = product_id_or_400(payload.get("product_id"))
    try:
        quantity = int(payload.get("quantity", 1))
    except (TypeError, ValueError):
        raise ApiError(400, {"error": "Quantity must be a whole number."})
    if quantity < 0:
        raise ApiError(400, {"error": "Quantity cannot be negative."})
    if quantity > MAX_CART_QUANTITY:
        raise ApiError(400, {"error": f"Quantity cannot exceed {MAX_CART_QUANTITY}."})
    is_set = bool(payload.get("is_set", False))

    # One transaction: lock the product and the cart line so concurrent adds can't oversell
    product = _active_product(db, product_id, for_update=True)
    cart = _get_or_create(db, Cart, user.id, created_at=datetime.now(timezone.utc))
    item = db.scalar(select(CartItem).where(CartItem.cart_id == cart.id, CartItem.product_id == product.id).with_for_update())

    requested = quantity if is_set else quantity + (item.quantity if item else 0)
    if requested > product.stock:
        db.rollback()  # nothing is saved, so no phantom line is left behind (BUG-012)
        raise ApiError(400, {"error": f"Only {product.stock} units are available."})

    if requested == 0:
        if item:
            db.delete(item)
        db.commit()
        return "Product removed from cart"

    if item:
        item.quantity = requested
    else:
        db.add(CartItem(cart_id=cart.id, product_id=product.id, quantity=requested))
    db.commit()
    return "Cart updated successfully"


def remove_from_cart(db, user, raw_product_id):
    product_id = product_id_or_400(raw_product_id)
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is None:
        raise ApiError(404, {"detail": "No Cart matches the given query."})
    db.execute(delete(CartItem).where(CartItem.cart_id == cart.id, CartItem.product_id == product_id))
    db.commit()


# ── Wishlist ─────────────────────────────────────────────────────────────────

def get_wishlist(db, user):
    """Returns (wishlist, active products newest first, as Django's Product ordering)."""
    wishlist = _get_or_create(db, Wishlist, user.id)
    db.commit()
    products = db.scalars(
        select(Product).options(selectinload(Product.category))
        .join(wishlist_products, wishlist_products.c.product_id == Product.id)
        .where(wishlist_products.c.wishlist_id == wishlist.id, Product.is_deleted.is_(False))
        .order_by(Product.created_at.desc())
    ).all()
    return wishlist, products


def add_to_wishlist(db, user, raw_product_id):
    product = _active_product(db, product_id_or_400(raw_product_id))
    wishlist = _get_or_create(db, Wishlist, user.id)
    db.execute(pg_insert(wishlist_products).values(wishlist_id=wishlist.id, product_id=product.id)
               .on_conflict_do_nothing(index_elements=["wishlist_id", "product_id"]))  # adding twice is fine
    db.commit()


def remove_from_wishlist(db, user, raw_product_id):
    product_id = product_id_or_400(raw_product_id)
    wishlist = db.scalar(select(Wishlist).where(Wishlist.user_id == user.id))
    if wishlist is None:
        raise ApiError(404, {"detail": "No Wishlist matches the given query."})
    db.execute(delete(wishlist_products).where(wishlist_products.c.wishlist_id == wishlist.id,
                                               wishlist_products.c.product_id == product_id))
    db.commit()
