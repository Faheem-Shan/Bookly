"""Test setup: a separate PostgreSQL database `<name>_api_test`, created and dropped here.

Your real database is never touched: the tables are created only in a database whose
name ends with `_api_test`, and the run stops if that is not the case.
"""
import os
from pathlib import Path
from urllib.parse import urlparse

import psycopg2
import pytest
from dotenv import dotenv_values

API_DIR = Path(__file__).resolve().parent.parent


def _base_database_url():
    return (os.getenv("DATABASE_URL")
            or dotenv_values(API_DIR / ".env").get("DATABASE_URL")
            or dotenv_values(API_DIR.parent / "Backend" / ".env").get("DATABASE_URL"))


_base = urlparse(_base_database_url().replace("postgres://", "postgresql://", 1))
TEST_DB = _base.path.lstrip("/") + "_api_test"

# Must be set BEFORE the app is imported (config reads them at import time)
os.environ["DATABASE_URL"] = _base._replace(path="/" + TEST_DB).geturl()
os.environ.setdefault("SECRET_KEY", "test-only-secret-key-0123456789abcdefghijklmnopqrstuvwxyz")
os.environ["EMAIL_BACKEND"] = "memory"
os.environ["THROTTLE_ENABLED"] = "False"
os.environ["PASSWORD_ITERATIONS"] = "1000"  # fast hashing in tests only
os.environ["FRONTEND_BASE_URL"] = "http://localhost:5173"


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

    from app.db import Base, engine
    from app import models  # noqa: F401  (registers the tables)
    Base.metadata.create_all(engine)
    yield
    engine.dispose()
    with conn.cursor() as cur:
        cur.execute(f'DROP DATABASE IF EXISTS "{TEST_DB}"')
    conn.close()


@pytest.fixture(autouse=True)
def clean_tables(test_database):
    from app.db import engine
    from app import emails
    yield
    emails.outbox.clear()
    with engine.begin() as connection:
        connection.exec_driver_sql(
            "TRUNCATE token_blacklist_blacklistedtoken, token_blacklist_outstandingtoken, "
            "accounts_profile, auth_user RESTART IDENTITY CASCADE")


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app)


@pytest.fixture
def make_user():
    """Create a user directly in the database (active by default)."""
    from datetime import datetime, timezone
    from app.db import SessionLocal
    from app.models import Profile, User
    from app.security import hash_password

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
