"""M06 Admin panel — the scenarios from the former Django admin_panel app, plus status email and category cleanup."""
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.services import email_service as emails

ADDRESS = {"full_name": "Asha Reader", "phone": "9876543210", "address_line1": "12 Library Road",
           "city": "Kochi", "state": "Kerala", "pincode": "682001"}

ADMIN_ENDPOINTS = [
    ("get", "/api/admin/dashboard/"), ("get", "/api/admin/users/"), ("patch", "/api/admin/users/1/toggle-block/"),
    ("post", "/api/admin/categories/"), ("patch", "/api/admin/categories/1/"), ("delete", "/api/admin/categories/1/"),
    ("get", "/api/admin/orders/"), ("patch", "/api/admin/orders/1/update-status/"), ("get", "/api/admin/products/"),
    ("post", "/api/admin/products/"), ("get", "/api/admin/products/1/"), ("delete", "/api/admin/products/1/"),
]


def db():
    from app.database.connection import SessionLocal
    return SessionLocal()


@pytest.fixture
def admin(make_user, admin_headers):
    make_user("admin", is_staff=True)
    return admin_headers("admin")


@pytest.fixture
def customer(make_user, auth_headers):
    make_user("buyer")
    return auth_headers("buyer")


def place_cod(client, headers, book, quantity=2):
    client.post("/api/cart/add/", json={"product_id": book.id, "quantity": quantity}, headers=headers)
    return client.post("/api/orders/place-cod/", json={"shipping_address": ADDRESS}, headers=headers).json()["order_id"]


def stock(book):
    from app.models import Product
    with db() as s:
        return s.get(Product, book.id).stock


def add_order(username, **fields):
    from app.models import Order, User
    with db() as s:
        order = Order(user_id=s.scalar(select(User.id).where(User.username == username)),
                      created_at=datetime.now(timezone.utc), **{"total_price": Decimal("1"), **fields})
        s.add(order)
        s.commit()
        return order.id


# ── Permissions ──────────────────────────────────────────────────────────────

def test_customers_get_403_and_anonymous_401(client, customer):
    for method, url in ADMIN_ENDPOINTS:
        assert getattr(client, method)(url, headers=customer).status_code == 403, f"{method} {url}"
        assert getattr(client, method)(url).status_code == 401, f"{method} {url}"


def test_category_list_is_public(client, make_category):
    make_category("Poetry")
    assert client.get("/api/admin/categories/").json()[0]["name"] == "Poetry"


# ── Orders ───────────────────────────────────────────────────────────────────

def test_lifecycle_case_insensitive_and_status_emails(client, admin, customer, make_product):
    order_id = place_cod(client, customer, make_product(stock=5))
    emails.outbox.clear()
    for value in ("processing", "SHIPPED", "Delivered"):
        response = client.patch(f"/api/admin/orders/{order_id}/update-status/", json={"status": value}, headers=admin)
        assert response.status_code == 200 and response.json()["message"] == "Status updated", value
    assert client.patch(f"/api/admin/orders/{order_id}/update-status/", json={"status": "DELIVERED"}, headers=admin).json() == \
        {"message": "Status unchanged", "status": "DELIVERED"}
    subjects = [m["subject"] for m in emails.outbox]
    assert subjects[1] == f"Update on ORD-{10000 + order_id}: Shipped - Bookstore" and len(subjects) == 3


def test_invalid_transition_value_and_unknown_order(client, admin, customer, make_product):
    order_id = place_cod(client, customer, make_product(stock=5))
    url = f"/api/admin/orders/{order_id}/update-status/"
    assert client.patch(url, json={"status": "DELIVERED"}, headers=admin).json() == {"error": "Cannot change order status from PENDING to DELIVERED"}
    bad = client.patch(url, json={"status": "LOST"}, headers=admin).json()
    assert bad["error"] == "Invalid order status" and "PAID" in bad["allowed_statuses"]
    assert client.patch(url, json={}, headers=admin).json() == {"error": "Status not provided"}
    assert client.patch("/api/admin/orders/999999/update-status/", json={"status": "PAID"}, headers=admin).status_code == 404


def test_cancel_restores_stock(client, admin, customer, make_product):
    book = make_product(stock=5)
    order_id = place_cod(client, customer, book, quantity=2)
    assert stock(book) == 3
    assert client.patch(f"/api/admin/orders/{order_id}/update-status/", json={"status": "CANCELLED"}, headers=admin).status_code == 200
    assert stock(book) == 5


def test_unpaid_online_order_cannot_be_fulfilled(client, admin, customer):
    order_id = add_order("buyer", total_price=Decimal("340"), razorpay_order_id="order_X")
    url = f"/api/admin/orders/{order_id}/update-status/"
    assert client.patch(url, json={"status": "PROCESSING"}, headers=admin).status_code == 400
    assert client.patch(url, json={"status": "PAID"}, headers=admin).status_code == 400
    assert client.patch(url, json={"status": "CANCELLED"}, headers=admin).status_code == 200


def test_dashboard_excludes_abandoned_and_cancelled(client, admin, customer, make_product):
    book = make_product(price="300", stock=10)
    place_cod(client, customer, book, quantity=1)              # 300 + 40 shipping = 340 counted
    cancelled = place_cod(client, customer, book, quantity=1)
    client.patch(f"/api/admin/orders/{cancelled}/update-status/", json={"status": "CANCELLED"}, headers=admin)
    add_order("buyer", total_price=Decimal("999"), razorpay_order_id="order_abandoned")
    make_product(title="Sold out", stock=0)
    data = client.get("/api/admin/dashboard/", headers=admin).json()
    assert (data["totalRevenue"], data["totalOrders"], data["pendingOrders"]) == (340.0, 2, 1)
    assert data["outOfStock"] == 1 and data["outOfStockProducts"][0]["title"] == "Sold out"
    assert isinstance(data["outOfStockProducts"][0]["price"], float)  # Django renders this Decimal as a number
    assert data["recentOrders"][0]["total"] == 340.0


def test_order_list_labels_payment_and_hides_abandoned(client, admin, customer, make_product):
    place_cod(client, customer, make_product(stock=5), quantity=1)
    add_order("buyer", razorpay_order_id="order_abandoned")
    paid = add_order("buyer", razorpay_order_id="order_paid", razorpay_payment_id="pay_1", status="PAID")
    rows = client.get("/api/admin/orders/", headers=admin).json()
    assert len(rows) == 2
    methods = {row["id"]: row["payment_method"] for row in rows}
    assert methods[paid] == "Online (Razorpay)" and "Cash on Delivery" in methods.values()
    assert rows[1]["customer_name"] == "buyer" and rows[1]["items"][0]["book_title"] == "Dracula"
    assert len(client.get("/api/admin/orders/?include_abandoned=true", headers=admin).json()) == 3


# ── Products ─────────────────────────────────────────────────────────────────

def test_create_product_without_offer_price_multipart(client, admin, make_category):
    category = make_category("Fiction")
    response = client.post("/api/admin/products/", headers=admin, data={
        "title": "New", "author": "A", "category": str(category.id), "price": "199", "offer_price": "",
        "stock": "4", "description": "D", "popular": "false"})
    assert response.status_code == 201, response.text
    assert response.json()["offer_price"] is None


def test_delete_is_soft_keeps_history_and_hides_from_admin(client, admin, customer, make_product):
    from app.models import OrderItem
    book = make_product(title="Keep history", stock=5)
    order_id = place_cod(client, customer, book, quantity=1)
    assert client.delete(f"/api/admin/products/{book.id}/", headers=admin).status_code == 204
    with db() as s:
        assert s.scalar(select(OrderItem.product_id).where(OrderItem.order_id == order_id)) == book.id
    assert book.id not in [p["id"] for p in client.get("/api/admin/products/", headers=admin).json()]
    assert client.get(f"/api/admin/products/{book.id}/", headers=admin).json() == {"detail": "Not found."}
    missing = client.patch(f"/api/admin/products/{book.id}/", json={"stock": 1}, headers=admin)
    assert missing.status_code == 404 and missing.content == b""  # Django's bare 404


def test_patch_stock_and_relative_image(client, admin, make_product):
    book = make_product(image="products/book_1.png")
    response = client.patch(f"/api/admin/products/{book.id}/", json={"stock": 12}, headers=admin)
    assert response.status_code == 200 and response.json()["stock"] == 12
    assert response.json()["image"] == "/media/products/book_1.png"  # relative, as in Django's admin views
    assert client.get(f"/api/admin/products/{book.id}/toggle-stock/", headers=admin).json()["id"] == book.id  # legacy alias


# ── Categories ───────────────────────────────────────────────────────────────

def test_create_rename_and_duplicate_names(client, admin):
    created = client.post("/api/admin/categories/", json={"name": "Poetry"}, headers=admin)
    assert created.status_code == 201
    assert client.post("/api/admin/categories/", json={"name": " poetry "}, headers=admin).json() == {"name": ["A category with this name already exists."]}
    assert client.post("/api/admin/categories/", json={"name": "   "}, headers=admin).json() == {"name": ["This field may not be blank."]}
    renamed = client.patch(f"/api/admin/categories/{created.json()['id']}/", json={"name": "Verse"}, headers=admin)
    assert renamed.json()["name"] == "Verse"
    unknown = client.patch("/api/admin/categories/99999/", json={"name": "X"}, headers=admin)
    assert unknown.status_code == 404 and unknown.content == b""


def test_cannot_delete_category_with_active_books(client, admin, make_category, make_product):
    category = make_category("History")
    make_product(category)
    response = client.delete(f"/api/admin/categories/{category.id}/", headers=admin)
    assert response.status_code == 409 and "1 active book" in response.json()["error"]


def test_delete_category_with_only_deleted_books_keeps_order_history(client, admin, customer, make_category, make_product):
    """The database has no ON DELETE rules; the service does Django's cascade itself."""
    from app.models import Category, OrderItem, Product
    category = make_category("Old")
    book = make_product(category, title="Retired", stock=5)
    order_id = place_cod(client, customer, book, quantity=1)
    client.delete(f"/api/admin/products/{book.id}/", headers=admin)
    assert client.delete(f"/api/admin/categories/{category.id}/", headers=admin).status_code == 204
    with db() as s:
        assert s.get(Category, category.id) is None and s.get(Product, book.id) is None
        item = s.scalar(select(OrderItem).where(OrderItem.order_id == order_id))
        assert item.product_id is None and item.product_title == "Retired"  # history kept, like SET_NULL


# ── Users ────────────────────────────────────────────────────────────────────

def test_block_unblock_and_immediate_effect(client, admin, make_user, auth_headers):
    from app.models import User
    make_user("victim")
    victim = auth_headers("victim")
    with db() as s:
        victim_id = s.scalar(select(User.id).where(User.username == "victim"))
    response = client.patch(f"/api/admin/users/{victim_id}/toggle-block/", headers=admin)
    assert response.json() == {"message": "User status updated", "is_blocked": True}
    assert client.get("/api/orders/", headers=victim).status_code == 401
    assert client.patch(f"/api/admin/users/{victim_id}/toggle-block/", headers=admin).json()["is_blocked"] is False


def test_cannot_block_self_or_admins_and_unknown_user(client, admin, make_user):
    from app.models import User
    make_user("admin2", is_staff=True)
    with db() as s:
        ids = dict(s.execute(select(User.username, User.id)).all())
    assert client.patch(f"/api/admin/users/{ids['admin']}/toggle-block/", headers=admin).json() == {"error": "You cannot block your own account"}
    assert client.patch(f"/api/admin/users/{ids['admin2']}/toggle-block/", headers=admin).json() == {"error": "Admin accounts cannot be blocked"}
    assert client.patch("/api/admin/users/99999/toggle-block/", headers=admin).json() == {"error": "User not found"}


def test_user_list(client, admin, make_user):
    make_user("a")
    make_user("b")
    rows = client.get("/api/admin/users/", headers=admin).json()
    assert len(rows) == 3 and rows[0]["username"] == "b" and "is_blocked" in rows[0]
    with db() as s:
        from app.models import User
        assert s.scalar(select(func.count()).select_from(User)) == 3


def test_admin_order_list_has_the_full_address_and_a_title_for_old_items(client, admin, customer, make_product):
    book = make_product(title="Khasakkinte Ithihasam", stock=5)
    order_id = place_cod(client, customer, book, quantity=1)
    from app.models import OrderItem
    with db() as s:  # an order saved before titles were stored: empty title snapshot
        s.query(OrderItem).filter(OrderItem.order_id == order_id).update({"product_title": ""})
        s.commit()

    order = next(o for o in client.get("/api/admin/orders/", headers=admin).json() if o["id"] == order_id)
    assert {k: order[f"shipping_{k}"] for k in ("full_name", "phone", "address_line1", "city", "state", "pincode")} == ADDRESS
    assert order["shipping_address_line2"] == ""
    assert order["items"][0]["book_title"] == "Khasakkinte Ithihasam"  # falls back to the book's title


def test_dashboard_counts_for_the_admin_bell(client, admin, customer):
    add_order("buyer", razorpay_order_id="o1", razorpay_payment_id="p1", status="PAID")          # to process
    add_order("buyer", razorpay_order_id="o2", razorpay_payment_id="p2", status="CANCELLED")     # refund due
    add_order("buyer", razorpay_order_id="o3", razorpay_payment_id="p3", status="FAILED",
              razorpay_refund_id="rfnd_1")                                                       # already refunded
    add_order("buyer", razorpay_order_id="o4", status="CANCELLED")                               # never paid
    data = client.get("/api/admin/dashboard/", headers=admin).json()
    assert (data["paidOrders"], data["refundsDue"]) == (1, 1)
