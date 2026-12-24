"""M01 Two-factor login for admins: setup, login with a code, recovery codes, and the admin gate."""
import time

import pyotp
import pytest

LOGIN, VERIFY = "/api/auth/login/", "/api/auth/2fa/verify/"
PASSWORD = "Str0ng!Passw0rd"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def code_for(secret, steps_ahead=0):
    return pyotp.TOTP(secret).at(int(time.time()) + 30 * steps_ahead)


@pytest.fixture
def boss(client, make_user):
    """An admin who just logged in with a password only (2FA not set up yet)."""
    make_user("boss", is_staff=True)
    return client.post(LOGIN, json={"username": "boss", "password": PASSWORD}).json()


def set_up(client, access):
    """Run setup + enable; returns (secret, enable response json)."""
    setup = client.post("/api/auth/2fa/setup/", json={}, headers=bearer(access)).json()
    enabled = client.post("/api/auth/2fa/enable/", json={"code": code_for(setup["secret"])}, headers=bearer(access))
    assert enabled.status_code == 200, enabled.json()
    return setup["secret"], enabled.json()


def test_admin_without_2fa_cannot_use_admin_pages_until_setup(client, boss):
    assert boss["user"]["two_factor_enabled"] is False
    gate = client.get("/api/admin/dashboard/", headers=bearer(boss["access"]))
    assert gate.status_code == 403 and gate.json()["code"] == "two_factor_required"

    setup = client.post("/api/auth/2fa/setup/", json={}, headers=bearer(boss["access"])).json()
    assert setup["otpauth_url"].startswith("otpauth://totp/Bookly%20Admin:boss?secret=")
    assert setup["qr_svg"].lstrip().startswith("<svg")

    wrong = client.post("/api/auth/2fa/enable/", json={"code": "000000"}, headers=bearer(boss["access"]))
    assert wrong.status_code == 400 and "code" in wrong.json()

    enabled = client.post("/api/auth/2fa/enable/", json={"code": code_for(setup["secret"])}, headers=bearer(boss["access"])).json()
    assert len(enabled["recovery_codes"]) == 8 and enabled["user"]["two_factor_enabled"] is True
    assert client.get("/api/admin/dashboard/", headers=bearer(enabled["access"])).status_code == 200
    assert client.get("/api/auth/2fa/", headers=bearer(enabled["access"])).json() == {"enabled": True, "recovery_codes_left": 8}


def test_login_with_2fa_needs_the_code_and_each_code_works_once(client, boss):
    secret, _ = set_up(client, boss["access"])

    first = client.post(LOGIN, json={"username": "boss", "password": PASSWORD}).json()
    assert first["two_factor_required"] is True and "access" not in first  # no tokens before the code

    bad = client.post(VERIFY, json={"ticket": first["ticket"], "code": "123456"})
    assert bad.status_code == 400
    assert client.post(VERIFY, json={"ticket": "forged", "code": code_for(secret)}).status_code == 401

    # the setup used the current step, so the next step's code is the next valid one
    ok = client.post(VERIFY, json={"ticket": first["ticket"], "code": code_for(secret, 1)})
    assert ok.status_code == 200 and ok.json()["user"]["role"] == "admin"
    assert client.get("/api/admin/dashboard/", headers=bearer(ok.json()["access"])).status_code == 200

    again = client.post(LOGIN, json={"username": "boss", "password": PASSWORD}).json()
    reused = client.post(VERIFY, json={"ticket": again["ticket"], "code": code_for(secret, 1)})
    assert reused.status_code == 400  # same code twice is refused


def test_refresh_keeps_the_2fa_mark(client, boss):
    _, enabled = set_up(client, boss["access"])
    fresh = client.post("/api/auth/token/refresh/", json={"refresh": enabled["refresh"]}).json()
    assert client.get("/api/admin/dashboard/", headers=bearer(fresh["access"])).status_code == 200
    # tokens from before 2FA (password-only login) still can't open admin pages
    assert client.get("/api/admin/dashboard/", headers=bearer(boss["access"])).status_code == 403


def test_recovery_code_logs_in_once_and_can_reset_the_app(client, boss):
    secret, enabled = set_up(client, boss["access"])
    recovery = enabled["recovery_codes"][0]

    ticket = client.post(LOGIN, json={"username": "boss", "password": PASSWORD}).json()["ticket"]
    ok = client.post(VERIFY, json={"ticket": ticket, "code": recovery.upper()})  # case and dashes don't matter
    assert ok.status_code == 200
    ticket = client.post(LOGIN, json={"username": "boss", "password": PASSWORD}).json()["ticket"]
    assert client.post(VERIFY, json={"ticket": ticket, "code": recovery}).status_code == 400  # used up

    access = ok.json()["access"]
    assert client.get("/api/auth/2fa/", headers=bearer(access)).json()["recovery_codes_left"] == 7
    # new phone: restarting setup needs a code (here another recovery code), then the new app's code
    assert client.post("/api/auth/2fa/setup/", json={}, headers=bearer(access)).status_code == 400
    restart = client.post("/api/auth/2fa/setup/", json={"code": enabled["recovery_codes"][1]}, headers=bearer(access))
    assert restart.status_code == 200 and restart.json()["secret"] != secret
    new = client.post("/api/auth/2fa/enable/", json={"code": code_for(restart.json()["secret"])}, headers=bearer(access))
    assert new.status_code == 200 and len(new.json()["recovery_codes"]) == 8


def test_customers_have_no_2fa_and_log_in_as_before(client, make_user, auth_headers):
    make_user()
    login = client.post(LOGIN, json={"username": "reader", "password": PASSWORD}).json()
    assert "access" in login and login["user"]["two_factor_enabled"] is False
    assert client.post("/api/auth/2fa/setup/", json={}, headers=auth_headers()).status_code == 403
