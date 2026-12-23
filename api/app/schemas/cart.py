"""Cart and wishlist JSON (same shape as Django's CartSerializer / WishlistSerializer)."""
from ..utils.helpers import media_url, money
from .book import product_json


def cart_json(cart):
    return {"id": cart.id, "items": [{
        "id": item.id,
        "product": item.product_id,
        "product_title": item.product.title,
        "product_price": money(item.product.price),
        "product_image": media_url(None, item.product.image),  # relative, as in Django
        "product_offer_price": money(item.product.offer_price),
        "quantity": item.quantity,
    } for item in cart.items]}


def wishlist_json(wishlist, products):
    # Django serialises the wishlist without request context, so image URLs are relative
    return {"id": wishlist.id, "products": [product_json(None, p) for p in products]}
