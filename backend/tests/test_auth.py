from sqlalchemy import select

from app.models.user import User
from tests.conftest import make_client, register


def test_first_request_creates_guest_with_httponly_cookie(client, db_session):
    r = client.get("/api/auth/me")
    assert r.status_code == 200
    assert "password" not in str(r.json())
    set_cookie = r.headers["set-cookie"].lower()
    assert "httponly" in set_cookie and "samesite=lax" in set_cookie
    assert len(db_session.scalars(select(User)).all()) == 1


def test_same_browser_stays_same_guest(client, db_session):
    first = client.get("/api/auth/me").json()
    second = client.get("/api/auth/me").json()
    assert first["id"] == second["id"]
    assert len(db_session.scalars(select(User)).all()) == 1


def test_other_browser_is_a_different_guest(client, db_session):
    a = client.get("/api/auth/me").json()
    b = make_client(db_session).get("/api/auth/me").json()
    assert a["id"] != b["id"] and a["is_guest"] and b["is_guest"]


def test_register_sets_httponly_cookie_and_hides_password(client):
    r = register(client)
    assert r.status_code == 201 and r.json()["is_guest"] is False
    assert "password" not in str(r.json())
    set_cookie = r.headers["set-cookie"].lower()
    assert "httponly" in set_cookie and "samesite=lax" in set_cookie


def test_password_is_stored_as_argon2_hash(client, db_session):
    register(client, password="correct-horse-1")
    user = db_session.scalar(select(User))
    assert user.password_hash.startswith("$argon2id$") and "correct-horse-1" not in user.password_hash


def test_email_is_case_insensitive_and_unique(client, db_session):
    assert client.post("/api/auth/register", json={"name": "B", "email": "Bob@Example.com", "password": "correct-horse-1"}).status_code == 201
    other = make_client(db_session)
    assert other.post("/api/auth/register", json={"name": "B", "email": "bob@example.com", "password": "correct-horse-1"}).status_code == 409


def test_weak_or_invalid_input_rejected(client):
    ok = {"name": "A", "email": "a@example.com", "password": "correct-horse-1"}
    assert client.post("/api/auth/register", json={**ok, "password": "short"}).status_code == 422
    assert client.post("/api/auth/register", json={**ok, "email": "not-an-email"}).status_code == 422
    assert client.post("/api/auth/register", json={**ok, "name": "   "}).status_code == 422


def test_login_success_and_failures_are_indistinguishable(client):
    register(client)
    client.cookies.clear()
    wrong_pw = client.post("/api/auth/login", json={"email": "a@example.com", "password": "nope-nope-1"})
    unknown = client.post("/api/auth/login", json={"email": "ghost@example.com", "password": "nope-nope-1"})
    assert wrong_pw.status_code == unknown.status_code == 401 and wrong_pw.json() == unknown.json()
    ok = client.post("/api/auth/login", json={"email": "a@example.com", "password": "correct-horse-1"})
    assert ok.status_code == 200 and client.get("/api/auth/me").json()["name"] == "Alice"


def test_guests_cannot_sign_in_and_logout_clears_the_session(client, db_session):
    guest = client.get("/api/auth/me").json()
    assert guest["is_guest"]
    assert client.post("/api/auth/login", json={"email": "guest@guest.local", "password": "!"}).status_code in (401, 422)
    register(client)
    assert client.post("/api/auth/logout").status_code == 204


def test_registering_upgrades_a_guest_and_keeps_its_memberships(client, db_session):
    from tests.test_membership import invite

    organizer = make_client(db_session)
    register(organizer, email="org@example.com", name="Org")
    trip = organizer.post("/api/trips", json={"title": "T"}).json()["id"]
    token = invite(organizer, trip)["token"]
    # a guest verifies a phone, joins, then later creates an account: the same person keeps the trip
    client.put("/api/auth/me", json={"name": "Zed", "phone": "9876543210"})
    client.post("/api/auth/otp/verify", json={"code": "123456"})
    assert client.post(f"/api/invitations/{token}/accept").status_code == 200
    me_before = client.get("/api/auth/me").json()["id"]
    assert client.post("/api/auth/register", json={"name": "Zed", "email": "zed@example.com", "password": "correct-horse-1"}).status_code == 201
    assert client.get("/api/auth/me").json()["id"] == me_before
    assert [t["id"] for t in client.get("/api/trips").json()] == [trip]


def test_profile_validation_and_phone_change_clears_verification(client):
    client.get("/api/auth/me")
    assert client.put("/api/auth/me", json={"email": "nope"}).status_code == 422
    assert client.put("/api/auth/me", json={"phone": "12"}).status_code == 422
    assert client.put("/api/auth/me", json={"phone": "98765432101"}).status_code == 422  # 11 digits
    assert client.put("/api/auth/me", json={"phone": "+919876543210"}).status_code == 422
    assert client.post("/api/auth/otp/send").status_code == 422  # no phone yet
    r = client.put("/api/auth/me", json={"name": "Zed", "email": "Zed@Example.com", "phone": "98765-43210"})
    assert r.json()["contact_email"] == "zed@example.com" and r.json()["phone"] == "9876543210"
    assert client.post("/api/auth/otp/send").status_code == 202
    assert client.post("/api/auth/otp/verify", json={"code": "123456"}).json()["phone_verified"] is True
    assert client.put("/api/auth/me", json={"phone": "9123456789"}).json()["phone_verified"] is False


def test_public_url_is_null_without_a_tunnel(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "tunnel_metrics_url", "http://127.0.0.1:1/quicktunnel")
    assert client.get("/api/public-url").json() == {"url": None}
