"""M03 Cart & Wishlist: /api/cart/* and /api/wishlist/*

Same rules and JSON as Backend/cart/views.py and Backend/wishlist/views.py:
quantities capped at 20 and at stock, soft-deleted books refused, invalid ids are 400.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Body, Depends
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, selectinload

from .catalogue import _money, media_url, product_json
from .db import get_db
from .deps import ApiError, get_current_user
from .models import Cart, CartItem, Product, User, Wishlist, wishlist_products

cart_router = APIRouter(prefix="/api/cart", tags=["cart"])
wishlist_router = APIRouter(prefix="/api/wishlist", tags=["wishlist"])

MAX_CART_QUANTITY = 20


def parse_product_id(raw):
    """Positive int, or None. (A non-numeric id used to reach the ORM and cause a 500.)"""
    try:
        product_id = int(raw)
    except (TypeError, ValueError):
        return None
    return product_id if product_id > 0 else None


def _product_id_or_400(payload):
    product_id = parse_product_id(payload.get("product_id"))
    if product_id is None:
        raise ApiError(400, {"error": "A valid product_id is required."})
    return product_id


def _get_or_create(db, model, user_id, **defaults):
    """Race-safe get-or-create on the unique user_id column."""
    db.execute(pg_insert(model).values(user_id=user_id, **defaults).on_conflict_do_nothing(index_elements=["user_id"]))
    return db.scalar(select(model).where(model.user_id == user_id))


def _active_product_for_update(db, product_id):
    product = db.scalar(select(Product).where(Product.id == product_id, Product.is_deleted.is_(False)).with_for_update())
    if product is None:
        raise ApiError(404, {"detail": "No Product matches the given query."})
    return product


# ── Cart ─────────────────────────────────────────────────────────────────────

def cart_json(cart):
    return {"id": cart.id, "items": [{
        "id": item.id,
        "product": item.product_id,
        "product_title": item.product.title,
        "product_price": _money(item.product.price),
        "product_image": media_url(None, item.product.image),
        "product_offer_price": _money(item.product.offer_price),
        "quantity": item.quantity,
    } for item in cart.items]}


@cart_router.get("/")
def get_cart(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = _get_or_create(db, Cart, user.id, created_at=datetime.now(timezone.utc))
    db.commit()
    cart = db.scalar(select(Cart).options(selectinload(Cart.items).selectinload(CartItem.product)).where(Cart.id == cart.id))
    return cart_json(cart)


@cart_router.post("/add/")
def add_to_cart(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    product_id = _product_id_or_400(payload)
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
    product = _active_product_for_update(db, product_id)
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
        return {"message": "Product removed from cart"}

    if item:
        item.quantity = requested
    else:
        db.add(CartItem(cart_id=cart.id, product_id=product.id, quantity=requested))
    db.commit()
    return {"message": "Cart updated successfully"}


@cart_router.post("/remove/")
def remove_from_cart(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    product_id = _product_id_or_400(payload)
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is None:
        raise ApiError(404, {"detail": "No Cart matches the given query."})
    db.execute(delete(CartItem).where(CartItem.cart_id == cart.id, CartItem.product_id == product_id))
    db.commit()
    return {"message": "Product removed from cart"}


# ── Wishlist ─────────────────────────────────────────────────────────────────

@wishlist_router.get("/")
def get_wishlist(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    wishlist = _get_or_create(db, Wishlist, user.id)
    db.commit()
    products = db.scalars(
        select(Product).options(selectinload(Product.category))
        .join(wishlist_products, wishlist_products.c.product_id == Product.id)
        .where(wishlist_products.c.wishlist_id == wishlist.id, Product.is_deleted.is_(False))  # deleted books hidden
        .order_by(Product.created_at.desc())  # Product's default ordering in Django
    ).all()
    # Django serialises the wishlist without request context, so image URLs are relative
    return {"id": wishlist.id, "products": [product_json(None, p) for p in products]}


@wishlist_router.post("/add/")
def add_to_wishlist(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    product_id = _product_id_or_400(payload)
    product = db.scalar(select(Product).where(Product.id == product_id, Product.is_deleted.is_(False)))
    if product is None:
        raise ApiError(404, {"detail": "No Product matches the given query."})
    wishlist = _get_or_create(db, Wishlist, user.id)
    db.execute(pg_insert(wishlist_products).values(wishlist_id=wishlist.id, product_id=product.id)
               .on_conflict_do_nothing(index_elements=["wishlist_id", "product_id"]))  # adding twice is fine
    db.commit()
    return {"message": "Product added to wishlist"}


@wishlist_router.post("/remove/")
def remove_from_wishlist(payload: dict = Body(default={}), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    product_id = _product_id_or_400(payload)
    wishlist = db.scalar(select(Wishlist).where(Wishlist.user_id == user.id))
    if wishlist is None:
        raise ApiError(404, {"detail": "No Wishlist matches the given query."})
    db.execute(delete(wishlist_products).where(wishlist_products.c.wishlist_id == wishlist.id,
                                               wishlist_products.c.product_id == product_id))
    db.commit()
    return {"message": "Product removed from wishlist"}
