"""M05 Razorpay — the scenarios from the former Django orders app (RazorpayCreateTests, RazorpayVerifyTests).

The gateway is always mocked: no request ever reaches Razorpay from the test-suite.
"""
import hashlib
import hmac
from datetime import datetime, timezone
from decimal import Decimal
from unittest import mock

import pytest
from sqlalchemy import func, select

from app.core import config
from app.services import email_service as emails

ADDRESS = {"full_name": "Asha Reader", "phone": "9876543210", "address_line1": "12 Library Road",
           "city": "Kochi", "state": "Kerala", "pincode": "682001"}
CREATE, VERIFY = "/api/orders/create-payment/", "/api/orders/verify-payment/"


def fake_gateway(order_id="order_TEST123", amount=46000, captured=True, order_status="paid"):
    client = mock.MagicMock()
    client.order.create.return_value = {"id": order_id, "amount": amount, "currency": "INR"}
    client.order.fetch.return_value = {"id": order_id, "amount": amount, "currency": "INR", "status": order_status}
    client.payment.fetch.return_value = {"id": "pay_TEST456", "order_id": order_id, "amount": amount, "currency": "INR",
                                         "status": "captured" if captured else "authorized", "captured": captured}
    return client


def gateway(client):
    return mock.patch("app.services.payment_service.razorpay_client", return_value=client)


def signature(order_id="order_TEST123", payment_id="pay_TEST456"):
    return hmac.new(config.RAZORPAY_KEY_SECRET.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()


def count_orders():
    from app.database.connection import SessionLocal
    from app.models import Order
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(Order))


def get_order(order_id):
    from app.database.connection import SessionLocal
    from app.models import Order
    with SessionLocal() as db:
        return db.get(Order, order_id)


def stock_of(book):
    from app.database.connection import SessionLocal
    from app.models import Product
    with SessionLocal() as db:
        return db.get(Product, book.id).stock


def set_stock(book, value):
    from app.database.connection import SessionLocal
    from app.models import Product
    with SessionLocal() as db:
        db.get(Product, book.id).stock = value
        db.commit()


@pytest.fixture
def buyer(make_user, auth_headers, make_product, client):
    """Dracula (210 offer) x2 in the cart: 420 + 40 shipping = 460.00 = 46000 paise."""
    make_user("buyer")
    headers = auth_headers("buyer")
    book = make_product(title="Dracula", price="350", offer_price="210", stock=5)
    client.post("/api/cart/add/", json={"product_id": book.id, "quantity": 2}, headers=headers)
    return {"headers": headers, "book": book}


# ── create-payment ───────────────────────────────────────────────────────────

def test_create_payment_uses_server_side_amount(client, buyer):
    client_mock = fake_gateway()
    with gateway(client_mock):
        response = client.post(CREATE, json={"shipping_address": ADDRESS, "amount": 100}, headers=buyer["headers"])
    assert response.status_code == 200, response.text
    data = response.json()
    assert data == {"razorpay_order_id": "order_TEST123", "amount": 46000, "currency": "INR",
                    "key": "rzp_test_dummy", "db_order_id": data["db_order_id"]}
    assert client_mock.order.create.call_args[0][0] == {"amount": 46000, "currency": "INR", "payment_capture": 1}
    order = get_order(data["db_order_id"])
    assert (order.status, order.razorpay_order_id, order.total_price) == ("PENDING", "order_TEST123", Decimal("460.00"))
    assert stock_of(buyer["book"]) == 5  # nothing taken until payment is verified


def test_stock_checked_before_taking_payment(client, buyer):
    set_stock(buyer["book"], 1)
    client_mock = fake_gateway()
    with gateway(client_mock):
        response = client.post(CREATE, json={"shipping_address": ADDRESS}, headers=buyer["headers"])
    assert response.status_code == 400 and "Insufficient stock" in response.json()["error"]
    client_mock.order.create.assert_not_called()
    assert count_orders() == 0


def test_address_required_before_payment(client, buyer):
    client_mock = fake_gateway()
    with gateway(client_mock):
        assert client.post(CREATE, json={}, headers=buyer["headers"]).status_code == 400
    client_mock.order.create.assert_not_called()


def test_gateway_error_returns_502(client, buyer):
    client_mock = fake_gateway()
    client_mock.order.create.side_effect = Exception("network down")
    with gateway(client_mock):
        response = client.post(CREATE, json={"shipping_address": ADDRESS}, headers=buyer["headers"])
    assert response.status_code == 502 and count_orders() == 0


def test_missing_keys_returns_503(client, buyer, monkeypatch):
    monkeypatch.setattr(config, "RAZORPAY_KEY_SECRET", "")
    response = client.post(CREATE, json={"shipping_address": ADDRESS}, headers=buyer["headers"])
    assert response.status_code == 503
    assert response.json() == {"error": "Online payment is currently unavailable. Please use Cash on Delivery."}


def test_create_payment_requires_auth(client):
    assert client.post(CREATE, json={"shipping_address": ADDRESS}).status_code == 401
    assert client.post(VERIFY, json={}).status_code == 401


# ── verify-payment ───────────────────────────────────────────────────────────

@pytest.fixture
def pending(buyer):
    """A PENDING online order for 460.00 linked to order_TEST123."""
    from app.database.connection import SessionLocal
    from app.models import Order, User
    with SessionLocal() as db:
        user_id = db.scalar(select(User.id).where(User.username == "buyer"))
        order = Order(user_id=user_id, total_price=Decimal("460.00"), status="PENDING", razorpay_order_id="order_TEST123",
                      created_at=datetime.now(timezone.utc), shipping_full_name="Asha", shipping_city="Kochi")
        db.add(order)
        db.commit()
        return {**buyer, "order_id": order.id}


def verify(client, pending, client_mock=None, headers=None, **overrides):
    body = {"db_order_id": pending["order_id"], "razorpay_order_id": "order_TEST123",
            "razorpay_payment_id": "pay_TEST456", "razorpay_signature": signature(), **overrides}
    with gateway(client_mock or fake_gateway()):
        return client.post(VERIFY, json=body, headers=headers or pending["headers"])


def cart_lines():
    from app.database.connection import SessionLocal
    from app.models import CartItem
    with SessionLocal() as db:
        return db.scalar(select(func.count()).select_from(CartItem))


def test_valid_payment_marks_paid_deducts_stock_clears_cart(client, pending):
    response = verify(client, pending)
    assert response.status_code == 200, response.text
    assert response.json() == {"message": "Payment verified and order placed successfully.", "order_id": pending["order_id"]}
    order = get_order(pending["order_id"])
    assert (order.status, order.razorpay_payment_id) == ("PAID", "pay_TEST456")
    assert stock_of(pending["book"]) == 3 and cart_lines() == 0
    assert len(emails.outbox) == 1 and "Online (Razorpay)" in emails.outbox[0]["html"]


def test_replay_succeeds_without_fulfilling_twice(client, pending):
    """A repeated verify of the same payment (or one arriving after the webhook) shows success, changes nothing."""
    assert verify(client, pending).status_code == 200
    client.post("/api/cart/add/", json={"product_id": pending["book"].id, "quantity": 2}, headers=pending["headers"])
    response = verify(client, pending)
    assert response.status_code == 200 and response.json()["order_id"] == pending["order_id"]
    assert stock_of(pending["book"]) == 3 and cart_lines() == 1 and len(emails.outbox) == 1


def test_verify_with_another_payment_for_a_paid_order_is_rejected(client, pending):
    assert verify(client, pending).status_code == 200
    other = verify(client, pending, razorpay_payment_id="pay_OTHER", razorpay_signature=signature(payment_id="pay_OTHER"))
    assert other.status_code == 404


def test_forged_signature_rejected(client, pending):
    response = verify(client, pending, razorpay_signature="0" * 64)
    assert response.status_code == 400 and response.json() == {"error": "Payment verification failed. Invalid signature."}
    assert get_order(pending["order_id"]).status == "PENDING" and stock_of(pending["book"]) == 5


def test_other_users_order_is_not_accessible(client, pending, make_user, auth_headers):
    make_user("attacker")
    assert verify(client, pending, headers=auth_headers("attacker")).status_code == 404


def test_amount_mismatch_rejected(client, pending):
    response = verify(client, pending, client_mock=fake_gateway(amount=100))
    assert response.status_code == 400 and "do not match" in response.json()["error"]


def test_uncaptured_payment_rejected(client, pending):
    assert verify(client, pending, client_mock=fake_gateway(captured=False, order_status="attempted")).status_code == 400


def test_gateway_lookup_failure_502(client, pending):
    client_mock = fake_gateway()
    client_mock.payment.fetch.side_effect = Exception("timeout")
    assert verify(client, pending, client_mock=client_mock).status_code == 502


def test_malformed_fields_400(client, pending):
    assert verify(client, pending, db_order_id="abc").json() == {"error": "Invalid order id"}
    assert verify(client, pending, razorpay_signature=["x"]).json() == {"error": "Invalid payment verification fields"}
    assert client.post(VERIFY, json={}, headers=pending["headers"]).json() == {"error": "Missing payment verification fields"}


def test_captured_payment_with_sold_out_stock_is_recorded_as_failed(client, pending):
    set_stock(pending["book"], 1)
    response = verify(client, pending)
    assert response.status_code == 400 and "will be refunded" in response.json()["error"]
    order = get_order(pending["order_id"])
    assert (order.status, order.razorpay_payment_id) == ("FAILED", "pay_TEST456")
    assert stock_of(pending["book"]) == 1


def test_cart_changed_after_payment_is_recorded_as_failed(client, pending):
    client.post("/api/cart/add/", json={"product_id": pending["book"].id, "quantity": 1, "is_set": True}, headers=pending["headers"])
    response = verify(client, pending)
    assert response.status_code == 400 and response.json()["error"].startswith("Cart changed after payment was created.")
    assert get_order(pending["order_id"]).status == "FAILED"


def test_concurrent_verifies_fulfil_the_order_once(client, pending):
    """Two simultaneous verify calls for the same payment: the order is fulfilled once, both see success."""
    import threading
    from fastapi.testclient import TestClient
    from app.main import app
    results, barrier = [], threading.Barrier(2)
    body = {"db_order_id": pending["order_id"], "razorpay_order_id": "order_TEST123",
            "razorpay_payment_id": "pay_TEST456", "razorpay_signature": signature()}

    def run():
        local = TestClient(app)
        barrier.wait()
        results.append(local.post(VERIFY, json=body, headers=pending["headers"]).status_code)

    with gateway(fake_gateway()):  # patched once for both threads (patches are process-wide)
        threads = [threading.Thread(target=run) for _ in range(2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
    assert results == [200, 200] and stock_of(pending["book"]) == 3
    assert get_order(pending["order_id"]).status == "PAID" and len(emails.outbox) == 1


# ── Razorpay webhook ─────────────────────────────────────────────────────────

WEBHOOK = "/api/orders/razorpay-webhook/"
WEBHOOK_SECRET = "whsec_test_only"


@pytest.fixture
def webhook_secret(monkeypatch):
    monkeypatch.setattr(config, "RAZORPAY_WEBHOOK_SECRET", WEBHOOK_SECRET)


def webhook_body(event="payment.captured", order_id="order_TEST123", payment_id="pay_TEST456",
                 amount=46000, status="captured", currency="INR"):
    import json
    payment = {"id": payment_id, "order_id": order_id, "amount": amount, "currency": currency, "status": status}
    return json.dumps({"event": event, "payload": {"payment": {"entity": payment}}}).encode()


def send_webhook(client, body, secret=WEBHOOK_SECRET):
    sig = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return client.post(WEBHOOK, content=body, headers={"X-Razorpay-Signature": sig, "Content-Type": "application/json"})


def test_webhook_completes_an_order_whose_customer_closed_the_browser(client, pending, webhook_secret):
    response = send_webhook(client, webhook_body())
    assert response.status_code == 200 and response.json() == {"status": "ok"}
    order = get_order(pending["order_id"])
    assert (order.status, order.razorpay_payment_id) == ("PAID", "pay_TEST456")
    assert stock_of(pending["book"]) == 3 and cart_lines() == 0
    assert len(emails.outbox) == 1


def test_webhook_order_paid_event_is_handled_too(client, pending, webhook_secret):
    assert send_webhook(client, webhook_body(event="order.paid")).status_code == 200
    assert get_order(pending["order_id"]).status == "PAID"


def test_webhook_with_bad_signature_changes_nothing(client, pending, webhook_secret):
    response = send_webhook(client, webhook_body(), secret="wrong-secret")
    assert response.status_code == 400 and response.json() == {"error": "Invalid webhook signature."}
    no_header = client.post(WEBHOOK, content=webhook_body())
    assert no_header.status_code == 400
    assert get_order(pending["order_id"]).status == "PENDING" and stock_of(pending["book"]) == 5


def test_webhook_without_configured_secret_is_refused(client, pending, monkeypatch):
    monkeypatch.setattr(config, "RAZORPAY_WEBHOOK_SECRET", "")
    assert send_webhook(client, webhook_body(), secret="anything").status_code == 503
    assert get_order(pending["order_id"]).status == "PENDING"


def test_webhook_signed_but_not_json_is_rejected(client, pending, webhook_secret):
    assert send_webhook(client, b"not json").status_code == 400


def test_webhook_ignores_other_events_and_mismatched_payments(client, pending, webhook_secret):
    for body in (webhook_body(event="payment.failed", status="failed"),
                 webhook_body(amount=100),
                 webhook_body(currency="USD"),
                 webhook_body(status="authorized"),
                 webhook_body(order_id="order_UNKNOWN")):
        assert send_webhook(client, body).status_code == 200  # acknowledged so Razorpay stops retrying
    assert get_order(pending["order_id"]).status == "PENDING" and stock_of(pending["book"]) == 5
    assert emails.outbox == []


def test_webhook_then_browser_verify_fulfils_once(client, pending, webhook_secret):
    assert send_webhook(client, webhook_body()).status_code == 200
    response = verify(client, pending)
    assert response.status_code == 200 and response.json()["order_id"] == pending["order_id"]
    assert stock_of(pending["book"]) == 3 and len(emails.outbox) == 1


def test_browser_verify_then_webhook_and_repeated_deliveries_fulfil_once(client, pending, webhook_secret):
    assert verify(client, pending).status_code == 200
    assert send_webhook(client, webhook_body()).status_code == 200
    assert send_webhook(client, webhook_body(event="order.paid")).status_code == 200
    assert stock_of(pending["book"]) == 3 and len(emails.outbox) == 1


def test_webhook_when_the_cart_changed_records_the_payment_for_refund(client, pending, webhook_secret):
    client.post("/api/cart/remove/", json={"product_id": pending["book"].id}, headers=pending["headers"])
    assert send_webhook(client, webhook_body()).status_code == 200
    order = get_order(pending["order_id"])
    assert (order.status, order.razorpay_payment_id) == ("FAILED", "pay_TEST456")
    assert stock_of(pending["book"]) == 5 and emails.outbox == []


def test_simultaneous_webhook_and_verify_fulfil_once(client, pending, webhook_secret):
    """The webhook and the browser's verify race each other: one fulfils, both answer 200, stock drops once."""
    import threading
    from fastapi.testclient import TestClient
    from app.main import app
    results, barrier = [], threading.Barrier(2)
    body = {"db_order_id": pending["order_id"], "razorpay_order_id": "order_TEST123",
            "razorpay_payment_id": "pay_TEST456", "razorpay_signature": signature()}

    def run_verify():
        local = TestClient(app)
        barrier.wait()
        results.append(local.post(VERIFY, json=body, headers=pending["headers"]).status_code)

    def run_webhook():
        local = TestClient(app)
        barrier.wait()
        results.append(send_webhook(local, webhook_body()).status_code)

    with gateway(fake_gateway()):
        threads = [threading.Thread(target=run_verify), threading.Thread(target=run_webhook)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
    assert results == [200, 200] and stock_of(pending["book"]) == 3
    assert get_order(pending["order_id"]).status == "PAID" and len(emails.outbox) == 1


# ── Refunds (admin) ──────────────────────────────────────────────────────────

def refund_gateway():
    client_mock = fake_gateway()
    client_mock.payment.refund.return_value = {"id": "rfnd_TEST789", "payment_id": "pay_TEST456", "amount": 46000}
    return client_mock


def refund(client, order_id, headers, client_mock=None):
    with gateway(client_mock or refund_gateway()):
        return client.post(f"/api/admin/orders/{order_id}/refund/", headers=headers)


@pytest.fixture
def failed_paid(client, pending):
    """Captured payment that couldn't be fulfilled (stock sold out): FAILED, money held."""
    set_stock(pending["book"], 1)
    assert verify(client, pending).status_code == 400
    return pending


def test_admin_refunds_a_failed_captured_payment(client, failed_paid, staff_headers):
    client_mock = refund_gateway()
    response = refund(client, failed_paid["order_id"], staff_headers, client_mock)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["razorpay_refund_id"] == "rfnd_TEST789" and body["refunded_at"] and body["refundable"] is False
    client_mock.payment.refund.assert_called_once_with("pay_TEST456", {"amount": 46000, "notes": {"order": body["order_number"]}})
    order = get_order(failed_paid["order_id"])
    assert (order.status, order.razorpay_refund_id) == ("FAILED", "rfnd_TEST789")
    assert any("Refunded" in mail["subject"] for mail in emails.outbox)


def test_admin_refunds_a_cancelled_paid_order(client, pending, staff_headers):
    assert verify(client, pending).status_code == 200
    for status in ("PROCESSING", "CANCELLED"):
        assert client.patch(f"/api/admin/orders/{pending['order_id']}/update-status/", json={"status": status},
                            headers=staff_headers).status_code == 200
    listed = [o for o in client.get("/api/admin/orders/", headers=staff_headers).json() if o["id"] == pending["order_id"]][0]
    assert listed["refundable"] is True
    assert refund(client, pending["order_id"], staff_headers).status_code == 200
    mine = client.get("/api/orders/", headers=pending["headers"]).json()
    assert mine[0]["refunded_at"] is not None


def test_refund_is_never_issued_twice(client, failed_paid, staff_headers):
    client_mock = refund_gateway()
    assert refund(client, failed_paid["order_id"], staff_headers, client_mock).status_code == 200
    again = refund(client, failed_paid["order_id"], staff_headers, client_mock)
    assert again.status_code == 400 and again.json() == {"error": "This order has already been refunded."}
    assert client_mock.payment.refund.call_count == 1


def test_orders_that_cannot_be_refunded(client, pending, staff_headers, make_product):
    # PENDING (no money captured)
    assert refund(client, pending["order_id"], staff_headers).status_code == 400
    # PAID and still being delivered
    assert verify(client, pending).status_code == 200
    response = refund(client, pending["order_id"], staff_headers)
    assert response.status_code == 400 and "can be refunded" in response.json()["error"]
    assert get_order(pending["order_id"]).razorpay_refund_id is None


def test_cancelled_cod_order_cannot_be_refunded(client, buyer, staff_headers):
    placed = client.post("/api/orders/place-cod/", json={"shipping_address": ADDRESS}, headers=buyer["headers"])
    order_id = placed.json()["order_id"]
    client.patch(f"/api/admin/orders/{order_id}/update-status/", json={"status": "CANCELLED"}, headers=staff_headers)
    assert refund(client, order_id, staff_headers).status_code == 400


def test_gateway_refund_failure_records_nothing(client, failed_paid, staff_headers):
    client_mock = refund_gateway()
    client_mock.payment.refund.side_effect = Exception("BAD_REQUEST_ERROR")
    response = refund(client, failed_paid["order_id"], staff_headers, client_mock)
    assert response.status_code == 502 and "Razorpay could not process the refund" in response.json()["error"]
    assert get_order(failed_paid["order_id"]).razorpay_refund_id is None


def test_refund_requires_staff(client, failed_paid, make_user, auth_headers):
    assert client.post(f"/api/admin/orders/{failed_paid['order_id']}/refund/").status_code == 401
    assert refund(client, failed_paid["order_id"], failed_paid["headers"]).status_code == 403
    assert get_order(failed_paid["order_id"]).razorpay_refund_id is None


def test_refund_unknown_order_and_missing_keys(client, failed_paid, staff_headers, monkeypatch):
    assert refund(client, 999999, staff_headers).status_code == 404
    monkeypatch.setattr(config, "RAZORPAY_KEY_SECRET", "")
    assert refund(client, failed_paid["order_id"], staff_headers).status_code == 503


def test_two_simultaneous_refund_clicks_refund_once(client, failed_paid, staff_headers):
    import threading
    from fastapi.testclient import TestClient
    from app.main import app
    results, barrier = [], threading.Barrier(2)
    client_mock = refund_gateway()

    def run():
        local = TestClient(app)
        barrier.wait()
        results.append(local.post(f"/api/admin/orders/{failed_paid['order_id']}/refund/", headers=staff_headers).status_code)

    with gateway(client_mock):
        threads = [threading.Thread(target=run) for _ in range(2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
    assert sorted(results) == [200, 400] and client_mock.payment.refund.call_count == 1
