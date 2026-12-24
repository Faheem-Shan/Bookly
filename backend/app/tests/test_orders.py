"""M04 Checkout & Orders — the COD and order-history scenarios from the former Django orders app"""
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.services import email_service as emails

VALID_ADDRESS = {
    "full_name": "Asha Reader", "phone": "9876543210", "address_line1": "12 Library Road",
    "address_line2": "Near Park", "city": "Kochi", "state": "Kerala", "pincode": "682001",
}
COD = "/api/orders/place-cod/"


@pytest.fixture
def buyer(make_user, auth_headers, make_product, client):
    """Logged-in customer with Dracula (210 offer price) x2 in the cart: 420 + 40 shipping = 460."""
    make_user("buyer")
    headers = auth_headers("buyer")
    book = make_product(title="Dracula", price="350", offer_price="210", stock=5)
    client.post("/api/cart/add/", json={"product_id": book.id, "quantity": 2}, headers=headers)
    return {"headers": headers, "book": book}


def db_get(model, **where):
    from app.database.connection import SessionLocal
    with SessionLocal() as db:
        return db.scalar(select(model).filter_by(**where))


def count(model):
    from app.database.connection import SessionLocal
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(model))


def stock_of(book):
    from app.models import Product
    return db_get(Product, id=book.id).stock


def cart_line_count():
    from app.models import CartItem
    return count(CartItem)


# ── COD checkout ─────────────────────────────────────────────────────────────

def test_cod_order_success(client, buyer):
    from app.models import Order, OrderItem
    response = client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=buyer["headers"])
    assert response.status_code == 200, response.text
    assert response.json()["message"] == "COD order placed successfully."
    order = db_get(Order, id=response.json()["order_id"])
    assert (order.status, order.total_price, order.shipping_city, order.razorpay_order_id) == ("PENDING", Decimal("460.00"), "Kochi", None)
    item = db_get(OrderItem, order_id=order.id)
    assert (item.quantity, item.price, item.product_title) == (2, Decimal("210.00"), "Dracula")
    assert stock_of(buyer["book"]) == 3 and cart_line_count() == 0
    assert len(emails.outbox) == 1 and emails.outbox[0]["subject"] == f"Order Confirmed: ORD-{10000 + order.id} - Bookstore"
    assert "Cash on Delivery (COD)" in emails.outbox[0]["html"]


def test_free_shipping_at_threshold(client, buyer):
    from app.models import Order
    client.post("/api/cart/add/", json={"product_id": buyer["book"].id, "quantity": 3, "is_set": True}, headers=buyer["headers"])
    order_id = client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=buyer["headers"]).json()["order_id"]
    assert db_get(Order, id=order_id).total_price == Decimal("630.00")  # 3 x 210 >= 499, no shipping


def test_client_supplied_total_is_ignored(client, buyer):
    from app.models import Order
    response = client.post(COD, json={"shipping_address": VALID_ADDRESS, "total_price": "1.00", "amount": 1}, headers=buyer["headers"])
    assert db_get(Order, id=response.json()["order_id"]).total_price == Decimal("460.00")


@pytest.mark.parametrize("payload,first_error", [
    ({}, "A shipping address is required."),
    ({"shipping_address": "just a string"}, "A shipping address is required."),
    ({"shipping_address": {**VALID_ADDRESS, "pincode": "12"}}, "Invalid shipping address (pincode): Enter a valid 6-digit PIN code."),
    ({"shipping_address": {**VALID_ADDRESS, "phone": "123"}}, "Invalid shipping address (phone): Enter a valid 10-digit mobile number."),
    ({"shipping_address": {**VALID_ADDRESS, "full_name": "x" * 300}}, "Invalid shipping address (full name): Ensure this field has no more than 200 characters."),
    ({"shipping_address": {**VALID_ADDRESS, "city": ""}}, "Invalid shipping address (city): This field may not be blank."),
])
def test_address_validation(client, buyer, payload, first_error):
    from app.models import Order
    response = client.post(COD, json=payload, headers=buyer["headers"])
    assert response.status_code == 400 and response.json()["error"] == first_error
    assert count(Order) == 0 and stock_of(buyer["book"]) == 5


def test_phone_with_country_code_is_normalised(client, buyer):
    from app.models import Order
    response = client.post(COD, json={"shipping_address": {**VALID_ADDRESS, "phone": "+91 98765 43210"}}, headers=buyer["headers"])
    assert db_get(Order, id=response.json()["order_id"]).shipping_phone == "9876543210"


def test_insufficient_stock_rolls_back(client, buyer):
    from app.database.connection import SessionLocal
    from app.models import Order, Product
    with SessionLocal() as db:
        db.get(Product, buyer["book"].id).stock = 1
        db.commit()
    response = client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=buyer["headers"])
    assert response.status_code == 400 and response.json()["error"] == 'Insufficient stock for "Dracula". Available: 1'
    assert count(Order) == 0 and cart_line_count() == 1


def test_deleted_product_cannot_be_checked_out(client, buyer):
    from app.database.connection import SessionLocal
    from app.models import Product
    with SessionLocal() as db:
        db.get(Product, buyer["book"].id).is_deleted = True
        db.commit()
    response = client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=buyer["headers"])
    assert response.status_code == 400 and "no longer available" in response.json()["error"]


def test_empty_cart_and_missing_cart(client, buyer, make_user, auth_headers):
    client.post("/api/cart/remove/", json={"product_id": buyer["book"].id}, headers=buyer["headers"])
    assert client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=buyer["headers"]).json() == {"error": "Cart is empty"}
    make_user("newcomer")
    no_cart = client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=auth_headers("newcomer"))
    assert no_cart.status_code == 404 and no_cart.json() == {"error": "Cart not found"}


def test_double_submit_places_one_order(client, buyer):
    """Two checkouts in a row: the second finds the cart already emptied."""
    from app.models import Order
    first = client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=buyer["headers"])
    second = client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=buyer["headers"])
    assert first.status_code == 200 and second.json() == {"error": "Cart is empty"}
    assert count(Order) == 1 and stock_of(buyer["book"]) == 3


def test_concurrent_checkouts_cannot_duplicate_an_order(make_user, make_product, client, auth_headers):
    """Real concurrency: two sessions race; the cart row lock lets exactly one order through."""
    import threading
    from app.models import Order
    make_user("racer")
    headers = auth_headers("racer")
    book = make_product(title="Race", stock=10)
    client.post("/api/cart/add/", json={"product_id": book.id, "quantity": 1}, headers=headers)
    results, barrier = [], threading.Barrier(2)

    def checkout():
        from fastapi.testclient import TestClient
        from app.main import app
        local = TestClient(app)
        barrier.wait()
        results.append(local.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=headers).status_code)

    threads = [threading.Thread(target=checkout) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(results) == [200, 400] and count(Order) == 1 and stock_of(book) == 9


def test_requires_auth(client):
    assert client.post(COD, json={"shipping_address": VALID_ADDRESS}).status_code == 401
    assert client.get("/api/orders/").status_code == 401


def test_confirmation_email_escapes_user_input(client, buyer):
    client.post(COD, json={"shipping_address": {**VALID_ADDRESS, "full_name": "<script>x</script>"}}, headers=buyer["headers"])
    assert "<script>" not in emails.outbox[0]["html"] and "&lt;script&gt;" in emails.outbox[0]["html"]


# ── Order history ────────────────────────────────────────────────────────────

def test_history_lists_only_own_real_orders(client, buyer, make_user, make_product):
    from app.database.connection import SessionLocal
    from app.models import Order, User
    client.post(COD, json={"shipping_address": VALID_ADDRESS}, headers=buyer["headers"])
    with SessionLocal() as db:
        buyer_id = db.scalar(select(User.id).where(User.username == "buyer"))
        now = datetime.now(timezone.utc)
        db.add(Order(user_id=buyer_id, total_price=1, created_at=now, razorpay_order_id="order_abandoned"))  # never paid
        db.add(Order(user_id=buyer_id, total_price=1, created_at=now, razorpay_order_id="order_paid",
                     razorpay_payment_id="pay_1", status="PAID"))
        db.commit()
    make_user("someone")
    with SessionLocal() as db:
        db.add(Order(user_id=db.scalar(select(User.id).where(User.username == "someone")), total_price=1, created_at=now))
        db.commit()

    data = client.get("/api/orders/", headers=buyer["headers"]).json()
    assert [o["payment_method"] for o in data] == ["ONLINE", "COD"]  # newest first; abandoned + other user's hidden
    cod = data[1]
    assert cod["order_number"] == f"ORD-{10000 + cod['id']}" and cod["total_price"] == "460.00"
    assert cod["items"][0]["book_title"] == "Dracula" and cod["items"][0]["price"] == "210.00"
    assert set(cod) == {"id", "order_number", "status", "total_price", "created_at", "razorpay_order_id",
                        "razorpay_payment_id", "refunded_at", "payment_method", "shipping_full_name", "shipping_phone",
                        "shipping_address_line1", "shipping_address_line2", "shipping_city", "shipping_state",
                        "shipping_pincode", "items"}
    assert cod["refunded_at"] is None
