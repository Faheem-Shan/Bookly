"""Production security settings: startup checks, response headers, docs, hosts and upload size."""
import io
import os
import subprocess
import sys
from pathlib import Path

from app.core import config

BACKEND_DIR = Path(__file__).resolve().parents[2]


def run_python(code, **env):
    """Run code in a fresh interpreter (settings are read at import) with extra environment variables."""
    return subprocess.run([sys.executable, "-c", code], cwd=BACKEND_DIR, capture_output=True, text=True,
                          env={**os.environ, **env}, timeout=60)


def test_production_refuses_a_weak_secret_key():
    weak = run_python("import app.core.config", DEBUG="False", SECRET_KEY="short-key")
    assert weak.returncode != 0 and "SECRET_KEY must be at least 50 characters" in weak.stderr
    assert run_python("import app.core.config", DEBUG="True", SECRET_KEY="short-key").returncode == 0  # development
    assert run_python("import app.core.config", DEBUG="False", SECRET_KEY="x" * 50).returncode == 0


def test_security_headers_on_api_responses(client):
    for response in (client.get("/api/products/categories/"), client.get("/api/no-such-endpoint/")):
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        assert response.headers["X-Frame-Options"] == "DENY"
        assert response.headers["Referrer-Policy"] == "same-origin"
        assert response.headers["Content-Security-Policy"] == "default-src 'none'; frame-ancestors 'none'"
        assert "Strict-Transport-Security" not in response.headers  # off unless served over HTTPS


def test_hsts_when_enabled(client, monkeypatch):
    monkeypatch.setattr(config, "SECURE_HSTS", True)
    assert client.get("/api/products/categories/").headers["Strict-Transport-Security"] == "max-age=31536000; includeSubDomains"


def test_api_docs_are_off_in_production(client):
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404


def test_api_docs_can_be_turned_on():
    code = ("from fastapi.testclient import TestClient; from app.main import app; "
            "print(TestClient(app).get('/openapi.json').status_code)")
    assert run_python(code, API_DOCS="True").stdout.strip() == "200"


def test_allowed_hosts_rejects_other_host_headers():
    code = ("from fastapi.testclient import TestClient; from app.main import app; c = TestClient(app); "
            "print(c.get('/x', headers={'host': 'evil.example'}).status_code, "
            "c.get('/x', headers={'host': 'api.bookly.test'}).status_code)")
    assert run_python(code, ALLOWED_HOSTS="api.bookly.test").stdout.strip() == "400 404"


def test_cors_allows_only_the_configured_origin():
    code = ("from fastapi.testclient import TestClient; from app.main import app; c = TestClient(app); "
            "h = {'Access-Control-Request-Method': 'POST'}; "
            "good = c.options('/api/auth/login/', headers={**h, 'Origin': 'https://shop.bookly.test'}); "
            "bad = c.options('/api/auth/login/', headers={**h, 'Origin': 'https://evil.example'}); "
            "print(good.headers.get('access-control-allow-origin'), bad.headers.get('access-control-allow-origin'))")
    result = run_python(code, CORS_ALLOWED_ORIGINS="https://shop.bookly.test")
    assert result.stdout.strip() == "https://shop.bookly.test None", result.stderr


def test_cover_upload_over_5_mb_is_rejected(client, staff_headers, make_category):
    category = make_category("Big")
    too_big = io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"0" * (5 * 1024 * 1024))
    response = client.post("/api/admin/products/", headers=staff_headers,
                           data={"title": "Huge", "author": "A", "description": "d", "price": "100",
                                 "stock": "1", "category": str(category.id)},
                           files={"image": ("huge.png", too_big, "image/png")})
    assert response.status_code == 400 and response.json()["image"] == ["The image must be 5 MB or smaller."]
    assert not list((config.MEDIA_ROOT / "products").glob("huge*"))
