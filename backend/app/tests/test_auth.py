"""M01 Accounts & Authentication — the scenarios from the former Django accounts app, on FastAPI."""
import re

from app.core import config
from app.services import email_service as emails
from app.core.security import RESET_SALT, VERIFY_SALT, encode_uid, make_user_token


def _link_params(body):
    return re.search(r"uid=([^&\s]+)", body).group(1), re.search(r"token=([^&\s]+)", body).group(1)


def _db_user(username):
    from app.database.connection import SessionLocal
    from app.models import User
    from sqlalchemy import select
    from sqlalchemy.orm import selectinload
    with SessionLocal() as db:  # load the profile now; the session closes on return
        return db.scalar(select(User).options(selectinload(User.profile)).where(User.username == username))


def _set_blocked(username, value=True):
    from app.database.connection import SessionLocal
    from app.models import Profile, User
    from sqlalchemy import select
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == username))
        db.scalar(select(Profile).where(Profile.user_id == user.id)).is_blocked = value
        db.commit()


# ── Registration ─────────────────────────────────────────────────────────────

def test_registration_creates_inactive_user_with_profile_and_sends_email(client):
    response = client.post("/api/auth/register/", json={"username": "newbie", "email": "n@example.com", "password": "Sup3r!Secret"})
    assert response.status_code == 201
    assert response.json()["success"] is True
    user = _db_user("newbie")
    assert user.is_active is False and user.profile is not None
    assert len(emails.outbox) == 1 and "/verify-email?uid=" in emails.outbox[0]["body"]


def test_weak_password_rejected(client):
    response = client.post("/api/auth/register/", json={"username": "weak", "email": "w@example.com", "password": "12345678"})
    assert response.status_code == 400
    assert "This password is entirely numeric." in response.json()["password"]
    assert "This password is too common." in response.json()["password"]
    assert _db_user("weak") is None


def test_password_too_similar_to_username(client):
    response = client.post("/api/auth/register/", json={"username": "johnsmith", "email": "j@example.com", "password": "johnsmith1"})
    assert response.status_code == 400
    assert response.json()["password"][0] == "The password is too similar to the username."


def test_duplicate_email_rejected_case_insensitive(client, make_user):
    make_user("first", email="dup@example.com")
    response = client.post("/api/auth/register/", json={"username": "second", "email": "DUP@example.com", "password": "Sup3r!Secret"})
    assert response.status_code == 400 and "email" in response.json()


def test_missing_and_invalid_fields(client, make_user):
    assert "email" in client.post("/api/auth/register/", json={"username": "noemail", "password": "Sup3r!Secret"}).json()
    make_user("taken")
    assert "username" in client.post("/api/auth/register/", json={"username": "taken", "email": "x@example.com", "password": "Sup3r!Secret"}).json()
    assert "username" in client.post("/api/auth/register/", json={"username": "bad name!", "email": "y@example.com", "password": "Sup3r!Secret"}).json()
    assert "email" in client.post("/api/auth/register/", json={"username": "okname", "email": "not-an-email", "password": "Sup3r!Secret"}).json()


# ── Email verification ───────────────────────────────────────────────────────

def test_valid_link_activates_and_is_single_use(client, make_user):
    user = make_user("pending", is_active=False)
    uid, token = encode_uid(user.id), make_user_token(user, VERIFY_SALT)
    first = client.get("/api/auth/verify-email/", params={"uid": uid, "token": token})
    assert first.status_code == 200 and _db_user("pending").is_active
    again = client.get("/api/auth/verify-email/", params={"uid": uid, "token": token})
    assert again.status_code == 200 and "already verified" in again.json()["message"]


def test_invalid_verification_token_rejected(client, make_user):
    user = make_user("pending", is_active=False)
    response = client.get("/api/auth/verify-email/", params={"uid": encode_uid(user.id), "token": "bogus-token"})
    assert response.status_code == 400 and not _db_user("pending").is_active


def test_legacy_reset_salt_link_still_verifies(client, make_user):
    user = make_user("pending", is_active=False)
    response = client.get("/api/auth/verify-email/", params={"uid": encode_uid(user.id), "token": make_user_token(user, RESET_SALT)})
    assert response.status_code == 200 and _db_user("pending").is_active


def test_verification_token_cannot_reset_password(client, make_user):
    user = make_user("pending", is_active=False)
    response = client.post("/api/auth/reset-password/", json={
        "uid": encode_uid(user.id), "token": make_user_token(user, VERIFY_SALT), "new_password": "N3w!Passw0rd"})
    assert response.status_code == 400


# ── Login, refresh, logout, blocking ─────────────────────────────────────────

def test_login_success_returns_tokens_and_role(make_user, login):
    make_user()
    data = login().json()
    assert data["success"] and data["access"] and data["refresh"]
    assert data["user"]["role"] == "user" and data["user"]["username"] == "reader"


def test_admin_login_role(make_user, login):
    make_user("boss", is_staff=True)
    assert login("boss").json()["user"]["role"] == "admin"


def test_wrong_password_and_missing_fields(client, make_user, login):
    make_user()
    assert login(password="wrong").status_code == 401
    assert login(username="nobody").status_code == 401
    assert client.post("/api/auth/login/", json={"username": "reader"}).status_code == 400


def test_unverified_user_told_to_verify_only_with_correct_password(make_user, login):
    make_user("unverified", is_active=False)
    response = login("unverified")
    assert response.status_code == 403 and "verify" in response.json()["message"].lower()
    assert login("unverified", "wrong").status_code == 401


def test_blocked_user_cannot_login(make_user, login):
    make_user(blocked=True)
    assert login().status_code == 403


def test_blocked_user_existing_access_token_rejected(client, make_user, auth_headers):
    make_user()
    headers = auth_headers()
    assert client.get("/api/auth/profile/", headers=headers).status_code == 200
    _set_blocked("reader")
    assert client.get("/api/auth/profile/", headers=headers).status_code == 401


def test_refresh_rotates_and_logout_blacklists(client, make_user, login):
    make_user()
    tokens = login().json()
    rotated = client.post("/api/auth/token/refresh/", json={"refresh": tokens["refresh"]})
    assert rotated.status_code == 200 and rotated.json()["refresh"] != tokens["refresh"]
    # old refresh token is blacklisted after rotation
    assert client.post("/api/auth/token/refresh/", json={"refresh": tokens["refresh"]}).status_code == 401

    new = rotated.json()
    headers = {"Authorization": f"Bearer {new['access']}"}
    assert client.post("/api/auth/logout/", json={"refresh": new["refresh"]}, headers=headers).status_code == 204
    assert client.post("/api/auth/token/refresh/", json={"refresh": new["refresh"]}).status_code == 401


def test_access_token_is_not_a_refresh_token(client, make_user, login):
    make_user()
    access = login().json()["access"]
    assert client.post("/api/auth/token/refresh/", json={"refresh": access}).status_code == 401


def test_cannot_revoke_someone_elses_refresh_token(client, make_user, login, auth_headers):
    make_user()
    make_user("other")
    others_refresh = login("other").json()["refresh"]
    response = client.post("/api/auth/logout/", json={"refresh": others_refresh}, headers=auth_headers())
    assert response.status_code == 403


def test_logout_and_profile_require_auth(client):
    assert client.post("/api/auth/logout/", json={"refresh": "x"}).status_code == 401
    assert client.get("/api/auth/profile/").status_code == 401
    assert client.get("/api/auth/profile/", headers={"Authorization": "Bearer garbage"}).status_code == 401


# ── Password reset ───────────────────────────────────────────────────────────

def test_full_reset_flow_from_email_link(client, make_user, login):
    make_user("forgetful", email="forgetful@example.com")
    assert client.post("/api/auth/forgot-password/", json={"email": "FORGETFUL@example.com"}).status_code == 200
    body = emails.outbox[0]["body"]
    assert "/reset-password?uid=" in body and "3 days" in body
    uid, token = _link_params(body)

    assert client.post("/api/auth/reset-password/", json={"uid": uid, "token": token, "new_password": "Br4nd!NewPass"}).status_code == 200
    assert login("forgetful", "Br4nd!NewPass").status_code == 200
    # single use: the password hash changed, so the same link no longer validates
    reuse = client.post("/api/auth/reset-password/", json={"uid": uid, "token": token, "new_password": "An0ther!Pass"})
    assert reuse.status_code == 400


def test_unknown_email_same_response_and_no_mail(client):
    response = client.post("/api/auth/forgot-password/", json={"email": "nobody@example.com"})
    assert response.status_code == 200 and emails.outbox == []


def test_reset_rejects_weak_password_and_garbage_uid(client, make_user):
    user = make_user("forgetful")
    weak = client.post("/api/auth/reset-password/", json={
        "uid": encode_uid(user.id), "token": make_user_token(user, RESET_SALT), "new_password": "password"})
    assert weak.status_code == 400
    garbage = client.post("/api/auth/reset-password/", json={"uid": "!!!", "token": "x", "new_password": "Br4nd!NewPass"})
    assert garbage.status_code == 400


# ── Profile and password change ──────────────────────────────────────────────

def test_get_and_patch_profile(client, make_user, auth_headers):
    make_user("me")
    headers = auth_headers("me")
    assert client.get("/api/auth/profile/", headers=headers).json()["username"] == "me"
    response = client.patch("/api/auth/profile/", json={"first_name": " Asha "}, headers=headers)
    assert response.status_code == 200
    assert response.json()["user"]["first_name"] == "Asha" and "pending_email" not in response.json()


def _confirm_link(mail_body):
    from urllib.parse import parse_qs, urlparse
    url = next(word for word in mail_body.split() if "/confirm-email?" in word)
    query = parse_qs(urlparse(url).query)
    return {"uid": query["uid"][0], "email": query["email"][0], "token": query["token"][0]}


def test_email_change_waits_for_confirmation_from_the_new_address(client, make_user, auth_headers):
    """BUG-043: a new email is saved only when the link sent to that address is opened."""
    make_user("me", email="old@example.com")
    headers = auth_headers("me")
    response = client.patch("/api/auth/profile/", json={"first_name": "Asha", "email": "New@Example.com"}, headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["pending_email"] == "New@Example.com" and "confirmation link" in body["message"]
    assert body["user"]["email"] == "old@example.com" and _db_user("me").email == "old@example.com"
    assert _db_user("me").first_name == "Asha"  # name changes are saved at once
    [mail] = [m for m in emails.outbox if m["to"] == "New@Example.com"]
    assert mail["subject"] == "Confirm your new email address - Bookly"

    link = _confirm_link(mail["body"])
    confirmed = client.post("/api/auth/confirm-email-change/", json=link)
    assert confirmed.status_code == 200 and confirmed.json() == {"message": "Your email address has been updated."}
    assert _db_user("me").email == "New@Example.com"
    again = client.post("/api/auth/confirm-email-change/", json=link)
    assert again.status_code == 400  # one use only: the token included the old address


def test_email_change_link_only_confirms_the_address_it_was_sent_to(client, make_user, auth_headers):
    make_user("me", email="old@example.com")
    client.patch("/api/auth/profile/", json={"email": "mine@example.com"}, headers=auth_headers("me"))
    link = _confirm_link(emails.outbox[-1]["body"])
    forged = client.post("/api/auth/confirm-email-change/", json={**link, "email": "attacker@example.com"})
    assert forged.status_code == 400 and _db_user("me").email == "old@example.com"
    assert client.post("/api/auth/confirm-email-change/", json={}).status_code == 400


def test_email_change_rejects_bad_or_taken_addresses_and_ignores_the_same_one(client, make_user, auth_headers):
    make_user("me", email="me@example.com")
    make_user("other", email="taken@example.com")
    headers = auth_headers("me")
    assert client.patch("/api/auth/profile/", json={"email": "not-an-email"}, headers=headers).json() == {"email": ["Enter a valid email address."]}
    same = client.patch("/api/auth/profile/", json={"email": "ME@example.com"}, headers=headers)
    assert same.status_code == 200 and "pending_email" not in same.json() and emails.outbox == []


def test_email_taken_after_the_link_was_sent_is_refused(client, make_user, auth_headers):
    make_user("me", email="me@example.com")
    client.patch("/api/auth/profile/", json={"email": "free@example.com"}, headers=auth_headers("me"))
    link = _confirm_link(emails.outbox[-1]["body"])
    make_user("quick", email="free@example.com")
    assert client.post("/api/auth/confirm-email-change/", json=link).status_code == 400
    assert _db_user("me").email == "me@example.com"


def test_resend_verification_only_mails_unverified_accounts(client, make_user):
    """BUG-047: same answer for every username; a new link only for an account waiting for verification."""
    expected = {"message": "If this account is waiting for verification, a new link has been sent to its email."}
    client.post("/api/auth/register/", json={"username": "waiting", "email": "w@example.com", "password": "Fresh!Reader2026"})
    emails.outbox.clear()
    make_user("verified")
    for username in ("verified", "nobody", ""):
        response = client.post("/api/auth/resend-verification/", json={"username": username})
        assert response.status_code == 200 and response.json() == expected
    assert emails.outbox == []
    response = client.post("/api/auth/resend-verification/", json={"username": "waiting"})
    assert response.json() == expected
    [mail] = emails.outbox
    assert mail["to"] == "w@example.com" and "verify-email?uid=" in mail["body"]
    link = mail["body"].split("verify-email?")[1].split()[0]
    assert client.get(f"/api/auth/verify-email/?{link}").status_code == 200


def test_profile_email_must_be_unique(client, make_user, auth_headers):
    make_user("me")
    make_user("other", email="taken@example.com")
    response = client.patch("/api/auth/profile/", json={"email": "Taken@example.com"}, headers=auth_headers("me"))
    assert response.status_code == 400


def test_change_password_rules_and_revokes_refresh_tokens(client, make_user, login):
    make_user("me")
    tokens = login("me").json()
    headers = {"Authorization": f"Bearer {tokens['access']}"}
    url = "/api/auth/change-password/"
    assert client.post(url, json={"current_password": "bad", "new_password": "N3w!Passw0rd", "confirm_password": "N3w!Passw0rd"}, headers=headers).status_code == 400
    assert client.post(url, json={"current_password": "Str0ng!Passw0rd", "new_password": "N3w!Passw0rd", "confirm_password": "different"}, headers=headers).status_code == 400
    ok = client.post(url, json={"current_password": "Str0ng!Passw0rd", "new_password": "N3w!Passw0rd", "confirm_password": "N3w!Passw0rd"}, headers=headers)
    assert ok.status_code == 200
    assert login("me", "N3w!Passw0rd").status_code == 200
    assert client.post("/api/auth/token/refresh/", json={"refresh": tokens["refresh"]}).status_code == 401


# ── Username check and throttling ────────────────────────────────────────────

def test_check_username(client, make_user):
    make_user("Existing")
    url = "/api/auth/check-username/"
    assert client.get(url, params={"username": "fresh_name"}).json()["available"] is True
    assert client.get(url, params={"username": "existing"}).json()["available"] is False
    assert client.get(url, params={"username": "ab"}).status_code == 400


def test_login_is_throttled(client, monkeypatch):
    monkeypatch.setattr(config, "THROTTLE_ENABLED", True)
    statuses = [client.post("/api/auth/login/", json={"username": "x", "password": "y"}).status_code for _ in range(11)]
    assert statuses[:10] == [401] * 10 and statuses[10] == 429
    assert "Expected available in" in client.post("/api/auth/login/", json={"username": "x", "password": "y"}).json()["detail"]


def test_rate_limit_is_stored_in_the_database(client, monkeypatch):
    """Counted in the database, so every API process sees the same hits (not per-process memory)."""
    from sqlalchemy import func, select
    from app.database.connection import SessionLocal
    from app.models import RateLimitHit
    monkeypatch.setattr(config, "THROTTLE_ENABLED", True)
    for _ in range(3):
        client.post("/api/auth/login/", json={"username": "x", "password": "y"})
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(RateLimitHit).where(RateLimitHit.key.like("auth:%"))) == 3


def test_simultaneous_requests_never_exceed_the_limit(client, monkeypatch):
    import threading
    from fastapi.testclient import TestClient
    from app.main import app
    monkeypatch.setattr(config, "THROTTLE_ENABLED", True)
    statuses, barrier = [], threading.Barrier(14)

    def run():
        local = TestClient(app)
        barrier.wait()
        statuses.append(local.post("/api/auth/login/", json={"username": "x", "password": "y"}).status_code)

    threads = [threading.Thread(target=run) for _ in range(14)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert statuses.count(401) == 10 and statuses.count(429) == 4


def test_bad_json_body_is_400(client):
    response = client.post("/api/auth/login/", content="not json", headers={"Content-Type": "application/json"})
    assert response.status_code == 400


def test_registration_checks_the_confirm_password_box(client):
    body = {"username": "newreader", "email": "n@example.com", "password": "Fresh!Reader2026"}
    mismatch = client.post("/api/auth/register/", json={**body, "confirm_password": "Fresh!Reader2027"})
    assert mismatch.status_code == 400 and mismatch.json()["confirm_password"] == ["The two passwords don't match."]
    assert _db_user("newreader") is None
    assert client.post("/api/auth/register/", json={**body, "confirm_password": body["password"]}).status_code == 201
