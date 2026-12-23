"""M03 Cart & Wishlist — the scenarios from Backend/cart/tests.py and Backend/wishlist/tests.py."""
import pytest
from sqlalchemy import event, func, select

CART, ADD, REMOVE = "/api/cart/", "/api/cart/add/", "/api/cart/remove/"


@pytest.fixture
def shopper(make_user, auth_headers):
    make_user()
    return auth_headers()


def add(client, headers, product_id, quantity=1, **extra):
    return client.post(ADD, json={"product_id": product_id, "quantity": quantity, **extra}, headers=headers)


def items(client, headers):
    return client.get(CART, headers=headers).json()["items"]


def cart_rows():
    from app.database.connection import SessionLocal
    from app.models import CartItem
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(CartItem))


# ── Cart ─────────────────────────────────────────────────────────────────────

def test_cart_requires_authentication(client):
    assert client.get(CART).status_code == 401
    assert client.post(ADD, json={"product_id": 1}).status_code == 401


def test_add_accumulates_and_exposes_prices(client, shopper, make_product):
    book = make_product(price="350", offer_price="210", stock=5, image="products/book_1.png")
    assert add(client, shopper, book.id, 2).status_code == 200
    assert add(client, shopper, book.id, 1).json() == {"message": "Cart updated successfully"}
    line = items(client, shopper)
    assert len(line) == 1 and line[0]["quantity"] == 3
    assert line[0]["product_price"] == "350.00" and line[0]["product_offer_price"] == "210.00"
    assert line[0]["product_image"] == "/media/products/book_1.png"  # relative, as in Django
    assert set(line[0]) == {"id", "product", "product_title", "product_price", "product_image", "product_offer_price", "quantity"}


def test_cannot_exceed_stock(client, shopper, make_product):
    book = make_product(stock=5)
    add(client, shopper, book.id, 4)
    response = add(client, shopper, book.id, 2)
    assert response.status_code == 400 and response.json() == {"error": "Only 5 units are available."}
    assert items(client, shopper)[0]["quantity"] == 4


def test_rejected_add_of_new_product_leaves_no_phantom_item(client, shopper, make_product):
    """BUG-012 regression: an over-stock add of a product not yet in the cart must save nothing."""
    book = make_product(stock=5)
    assert add(client, shopper, book.id, 6).status_code == 400
    assert items(client, shopper) == [] and cart_rows() == 0


def test_quantity_validation(client, shopper, make_product):
    book = make_product()
    assert add(client, shopper, book.id, -1).json() == {"error": "Quantity cannot be negative."}
    assert add(client, shopper, book.id, "two").json() == {"error": "Quantity must be a whole number."}
    assert add(client, shopper, book.id, 21).json() == {"error": "Quantity cannot exceed 20."}


def test_set_quantity_and_set_zero_removes(client, shopper, make_product):
    book = make_product()
    add(client, shopper, book.id, 3)
    assert add(client, shopper, book.id, 1, is_set=True).status_code == 200
    assert items(client, shopper)[0]["quantity"] == 1
    assert add(client, shopper, book.id, 0, is_set=True).json() == {"message": "Product removed from cart"}
    assert items(client, shopper) == []


def test_invalid_product_id_is_400(client, shopper):
    for bad in ("abc", None, -4, "1.5"):
        response = client.post(ADD, json={"product_id": bad}, headers=shopper)
        assert response.status_code == 400 and response.json() == {"error": "A valid product_id is required."}, bad
    assert client.post(REMOVE, json={"product_id": "abc"}, headers=shopper).status_code == 400


def test_unknown_or_deleted_product_404(client, shopper, make_product):
    assert add(client, shopper, 999999).status_code == 404
    gone = make_product(title="Gone", is_deleted=True)
    assert add(client, shopper, gone.id).json() == {"detail": "No Product matches the given query."}


def test_remove(client, shopper, make_product):
    book = make_product()
    add(client, shopper, book.id)
    assert client.post(REMOVE, json={"product_id": book.id}, headers=shopper).json() == {"message": "Product removed from cart"}
    assert items(client, shopper) == []


def test_remove_without_cart_is_404(client, shopper):
    assert client.post(REMOVE, json={"product_id": 1}, headers=shopper).json() == {"detail": "No Cart matches the given query."}


def test_carts_are_isolated_per_user(client, shopper, make_user, auth_headers, make_product):
    book = make_product()
    add(client, shopper, book.id, 2)
    make_user("other")
    other = auth_headers("other")
    assert items(client, other) == []
    add(client, other, book.id)
    client.post(REMOVE, json={"product_id": book.id}, headers=other)
    assert items(client, shopper)[0]["quantity"] == 2


def test_cart_read_query_count_does_not_grow_with_items(client, shopper, make_product):
    from app.database.connection import engine
    for i in range(6):
        add(client, shopper, make_product(title=f"B{i}").id)
    statements = []
    listener = lambda *args: statements.append(1)  # noqa: E731
    event.listen(engine, "before_cursor_execute", listener)
    try:
        assert len(items(client, shopper)) == 6
    finally:
        event.remove(engine, "before_cursor_execute", listener)
    assert len(statements) <= 7  # user, profile, cart upsert + select, items, products — never one per item


# ── Wishlist ─────────────────────────────────────────────────────────────────

def wishlist_ids(client, headers):
    return [p["id"] for p in client.get("/api/wishlist/", headers=headers).json()["products"]]


def test_wishlist_add_list_remove(client, shopper, make_product):
    book = make_product(image="products/book_1.png")
    assert client.post("/api/wishlist/add/", json={"product_id": book.id}, headers=shopper).json() == {"message": "Product added to wishlist"}
    client.post("/api/wishlist/add/", json={"product_id": book.id}, headers=shopper)  # adding twice is fine
    data = client.get("/api/wishlist/", headers=shopper).json()
    assert [p["id"] for p in data["products"]] == [book.id]
    assert data["products"][0]["image"] == "/media/products/book_1.png"  # relative, as in Django
    assert client.post("/api/wishlist/remove/", json={"product_id": book.id}, headers=shopper).json() == {"message": "Product removed from wishlist"}
    assert wishlist_ids(client, shopper) == []


def test_wishlist_invalid_product_id_400(client, shopper):
    assert client.post("/api/wishlist/add/", json={"product_id": "abc"}, headers=shopper).status_code == 400
    client.get("/api/wishlist/", headers=shopper)
    assert client.post("/api/wishlist/remove/", json={"product_id": "abc"}, headers=shopper).status_code == 400


def test_deleted_product_cannot_be_added_and_is_hidden(client, shopper, make_product):
    from app.database.connection import SessionLocal
    from app.models import Product
    gone = make_product(title="Gone", is_deleted=True)
    assert client.post("/api/wishlist/add/", json={"product_id": gone.id}, headers=shopper).status_code == 404
    book = make_product()
    client.post("/api/wishlist/add/", json={"product_id": book.id}, headers=shopper)
    with SessionLocal() as db:
        db.get(Product, book.id).is_deleted = True
        db.commit()
    assert wishlist_ids(client, shopper) == []


def test_wishlist_requires_auth(client):
    assert client.get("/api/wishlist/").status_code == 401
