"""Test setup: a separate PostgreSQL database `<name>_api_test`, created and dropped here.

Your real database is never touched: the tables are created only in a database whose
name ends with `_api_test`, and the run stops if that is not the case.
"""
import os
import tempfile
from pathlib import Path
from urllib.parse import urlparse

import psycopg2
import pytest
from dotenv import dotenv_values

API_DIR = Path(__file__).resolve().parents[2]  # api/


def _base_database_url():
    return os.getenv("DATABASE_URL") or dotenv_values(API_DIR / ".env").get("DATABASE_URL")


_base = urlparse(_base_database_url().replace("postgres://", "postgresql://", 1))
TEST_DB = _base.path.lstrip("/") + "_api_test"

# Must be set BEFORE the app is imported (config reads them at import time)
os.environ["DATABASE_URL"] = _base._replace(path="/" + TEST_DB).geturl()
os.environ.setdefault("SECRET_KEY", "test-only-secret-key-0123456789abcdefghijklmnopqrstuvwxyz")
os.environ["DEBUG"] = "False"  # tests run with production settings, the same locally and in CI
os.environ["EMAIL_BACKEND"] = "memory"
os.environ["EMAIL_RETRY_WORKER"] = "False"  # tests call email_service.deliver_due() themselves
os.environ["THROTTLE_ENABLED"] = "False"
os.environ["PASSWORD_ITERATIONS"] = "1000"  # fast hashing in tests only
os.environ["RAZORPAY_KEY_ID"] = "rzp_test_dummy"  # the gateway is always mocked in tests
os.environ["RAZORPAY_KEY_SECRET"] = "test_secret_for_unit_tests"
os.environ["FRONTEND_BASE_URL"] = "http://localhost:5173"
os.environ["MEDIA_ROOT"] = tempfile.mkdtemp(prefix="bookly-test-media-")  # uploads never touch the real media folder


def _admin_connection():
    conn = psycopg2.connect(dbname="postgres", user=_base.username, password=_base.password,
                            host=_base.hostname, port=_base.port or 5432)
    conn.autocommit = True
    return conn


@pytest.fixture(scope="session", autouse=True)
def test_database():
    assert TEST_DB.endswith("_api_test"), "refusing to run tests against a non-test database"
    conn = _admin_connection()
    with conn.cursor() as cur:
        cur.execute(f'DROP DATABASE IF EXISTS "{TEST_DB}"')
        cur.execute(f'CREATE DATABASE "{TEST_DB}"')

    from app.database.base import Base
    from app.database.connection import engine
    import app.models  # noqa: F401  (registers the tables)
    Base.metadata.create_all(engine)
    yield
    engine.dispose()
    with conn.cursor() as cur:
        cur.execute(f'DROP DATABASE IF EXISTS "{TEST_DB}"')
    conn.close()


@pytest.fixture(autouse=True)
def clean_tables(test_database):
    from app.database.connection import engine
    from app.services import email_service as emails
    yield
    emails.outbox.clear()
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "TRUNCATE token_blacklist_blacklistedtoken, token_blacklist_outstandingtoken, "
            "accounts_profile, auth_user, products_product, products_category, cart_cartitem, cart_cart, "
            "wishlist_wishlist_products, wishlist_wishlist, orders_orderitem, orders_order, api_rate_limit_hit, email_outbox "
            "RESTART IDENTITY CASCADE")


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app)


@pytest.fixture
def make_user():
    """Create a user directly in the database (active by default)."""
    from datetime import datetime, timezone
    from app.database.connection import SessionLocal
    from app.models import Profile, User
    from app.core.security import hash_password

    def _make(username="reader", password="Str0ng!Passw0rd", email=None, is_active=True,
              is_staff=False, blocked=False):
        with SessionLocal() as db:
            user = User(username=username, email=email if email is not None else f"{username}@example.com",
                        password=hash_password(password), is_active=is_active, is_staff=is_staff,
                        is_superuser=is_staff, first_name="", last_name="",
                        date_joined=datetime.now(timezone.utc))
            db.add(user)
            db.flush()
            db.add(Profile(user_id=user.id, role="user", is_blocked=blocked))
            db.commit()
            return user

    return _make


@pytest.fixture
def login(client):
    def _login(username="reader", password="Str0ng!Passw0rd"):
        return client.post("/api/auth/login/", json={"username": username, "password": password})
    return _login


@pytest.fixture
def auth_headers(login):
    def _headers(username="reader", password="Str0ng!Passw0rd"):
        return {"Authorization": f"Bearer {login(username, password).json()['access']}"}
    return _headers


@pytest.fixture
def make_category():
    from datetime import datetime, timezone
    from app.database.connection import SessionLocal
    from app.models import Category

    def _make(name="Fiction"):
        with SessionLocal() as db:
            category = Category(name=name, created_at=datetime.now(timezone.utc))
            db.add(category)
            db.commit()
            return category

    return _make


@pytest.fixture
def make_product(make_category):
    """Create a book (and a "Fiction" category when none is given)."""
    from datetime import datetime, timezone
    from decimal import Decimal
    from sqlalchemy import select
    from app.database.connection import SessionLocal
    from app.models import Category, Product

    def _make(category=None, title="Dracula", price="350.00", offer_price=None, stock=10, **extra):
        with SessionLocal() as db:
            if category is None:
                category = db.scalar(select(Category).where(Category.name == "Fiction")) or make_category("Fiction")
            product = Product(
                category_id=category.id, title=title, author=extra.pop("author", "Bram Stoker"),
                description=extra.pop("description", "A gothic classic."), price=Decimal(price),
                offer_price=Decimal(offer_price) if offer_price is not None else None, stock=stock,
                popular=extra.pop("popular", False), language=extra.pop("language", "English"),
                is_deleted=extra.pop("is_deleted", False),
                image=extra.pop("image", None), created_at=datetime.now(timezone.utc))
            db.add(product)
            db.commit()
            return product

    return _make


@pytest.fixture
def admin_headers():
    """Headers for an admin who signed in with a two-factor code (admin endpoints require it)."""
    def _headers(username):
        from sqlalchemy import select
        from app.database.connection import SessionLocal
        from app.models import User
        from app.services.auth_service import issue_tokens
        with SessionLocal() as db:
            user = db.scalar(select(User).where(User.username == username))
            user.profile.totp_enabled, user.profile.totp_secret = True, "JBSWY3DPEHPK3PXP"
            access, _ = issue_tokens(db, user, mfa=True)
            db.commit()
        return {"Authorization": f"Bearer {access}"}
    return _headers


@pytest.fixture
def staff_headers(make_user, admin_headers):
    make_user("staff", is_staff=True)
    return admin_headers("staff")