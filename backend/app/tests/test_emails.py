"""Email outbox: every email is stored, sent at once, and retried when sending fails."""
import logging
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.database.connection import SessionLocal
from app.models import EmailOutbox, User
from app.services import email_service as emails

REGISTER = {"username": "newreader", "email": "new@example.com", "password": "Fresh!Reader2026"}


def rows():
    with SessionLocal() as db:
        return db.scalars(select(EmailOutbox).order_by(EmailOutbox.id)).all()


def make_due(email_id):
    with SessionLocal() as db:
        db.get(EmailOutbox, email_id).next_attempt_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()


@pytest.fixture
def smtp_down(monkeypatch):
    def fail(*args, **kwargs):
        raise ConnectionError("SMTP unreachable")
    monkeypatch.setattr(emails, "_deliver", fail)


def test_sent_email_is_recorded_and_its_body_erased(client):
    assert client.post("/api/auth/register/", json=REGISTER).status_code == 201
    [row] = rows()
    assert (row.status, row.attempts, row.to_address) == ("sent", 1, "new@example.com")
    assert row.body == "" and row.html_body is None and row.sent_at is not None  # no link left in the database
    assert len(emails.outbox) == 1 and "verify-email?uid=" in emails.outbox[0]["body"]


def test_registration_succeeds_while_smtp_is_down_and_the_email_follows(client, smtp_down, monkeypatch):
    response = client.post("/api/auth/register/", json=REGISTER)
    assert response.status_code == 201  # previously a 503 that discarded the account
    with SessionLocal() as db:
        assert db.scalar(select(User.is_active).where(User.username == "newreader")) is False
    [row] = rows()
    assert (row.status, row.attempts) == ("pending", 1) and "SMTP unreachable" in row.last_error
    assert "verify-email?uid=" in row.body  # kept until it is sent
    assert emails.outbox == []

    monkeypatch.undo()  # SMTP is back
    make_due(row.id)
    assert emails.deliver_due() == 1
    assert rows()[0].status == "sent" and len(emails.outbox) == 1
    link = emails.outbox[0]["body"].split("verify-email?")[1].split()[0]
    assert client.get(f"/api/auth/verify-email/?{link}").status_code == 200


def test_retry_waits_until_it_is_due(client, smtp_down):
    client.post("/api/auth/register/", json=REGISTER)
    [row] = rows()
    wait = row.next_attempt_at - datetime.now(timezone.utc)
    assert timedelta(seconds=50) < wait <= timedelta(minutes=1)  # first retry after about a minute
    assert emails.deliver_due() == 0 and rows()[0].attempts == 1


def test_backoff_then_gives_up_after_five_attempts(client, smtp_down, caplog):
    client.post("/api/auth/register/", json=REGISTER)
    email_id = rows()[0].id
    expected_waits = [timedelta(minutes=5), timedelta(minutes=30), timedelta(hours=2)]
    for wait in expected_waits:
        make_due(email_id)
        emails.deliver_due()
        row = rows()[0]
        assert row.status == "pending"
        assert wait - timedelta(seconds=10) < row.next_attempt_at - datetime.now(timezone.utc) <= wait
    make_due(email_id)
    with caplog.at_level(logging.ERROR):
        emails.deliver_due()
    row = rows()[0]
    assert (row.status, row.attempts) == ("failed", 5) and row.body == ""
    assert "EMAIL FAILED after 5 attempts" in caplog.text
    make_due(email_id)
    assert emails.deliver_due() == 0  # never retried again


def test_order_email_failure_never_affects_the_order_and_is_retried(client, make_user, auth_headers, make_product,
                                                                   smtp_down, monkeypatch):
    make_user("buyer")
    headers = auth_headers("buyer")
    book = make_product(title="Dracula", price="350", offer_price="210", stock=5)
    client.post("/api/cart/add/", json={"product_id": book.id, "quantity": 1}, headers=headers)
    address = {"full_name": "Asha Reader", "phone": "9876543210", "address_line1": "12 Library Road",
               "city": "Kochi", "state": "Kerala", "pincode": "682001"}
    response = client.post("/api/orders/place-cod/", json={"shipping_address": address}, headers=headers)
    assert response.status_code == 200
    [row] = rows()
    assert row.status == "pending" and row.subject.startswith("Order Confirmed")
    monkeypatch.undo()
    make_due(row.id)
    emails.deliver_due()
    assert rows()[0].status == "sent" and "Order Confirmed" in emails.outbox[0]["subject"]


def test_two_processes_never_send_the_same_email_twice(client, smtp_down, monkeypatch):
    import threading
    client.post("/api/auth/register/", json=REGISTER)
    monkeypatch.undo()
    email_id = rows()[0].id
    make_due(email_id)
    barrier = threading.Barrier(2)

    def worker():
        barrier.wait()
        emails.deliver_due()

    threads = [threading.Thread(target=worker) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(emails.outbox) == 1 and rows()[0].attempts == 2  # one failed attempt + one send


def test_finished_emails_are_deleted_after_30_days(client):
    old = datetime.now(timezone.utc) - timedelta(days=31)
    with SessionLocal() as db:
        db.add(EmailOutbox(to_address="a@example.com", subject="old", body="", status="sent", attempts=1,
                           next_attempt_at=old, created_at=old, sent_at=old))
        db.add(EmailOutbox(to_address="b@example.com", subject="recent", body="", status="sent", attempts=1,
                           next_attempt_at=old, created_at=datetime.now(timezone.utc)))
        db.commit()
    emails.deliver_due()
    assert [row.subject for row in rows()] == ["recent"]
