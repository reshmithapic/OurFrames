from sqlalchemy import select

from app.models.audit_log import AuditLog
from app.models.user import User
from tests.conftest import register


def test_register_sets_httponly_cookie_and_hides_password(client):
    r = register(client)
    assert r.status_code == 201
    body = r.json()
    assert body["email"] == "a@example.com" and "password" not in str(body)
    set_cookie = r.headers["set-cookie"].lower()
    assert "httponly" in set_cookie and "samesite=lax" in set_cookie


def test_password_is_stored_as_argon2_hash(client, db_session):
    register(client, password="correct-horse-1")
    user = db_session.scalar(select(User))
    assert user.password_hash.startswith("$argon2id$")
    assert "correct-horse-1" not in user.password_hash


def test_email_is_case_insensitive_and_unique(client):
    assert register(client, email="Bob@Example.com").status_code == 201
    assert register(client, email="bob@example.com").status_code == 409


def test_weak_or_invalid_input_rejected(client):
    assert register(client, password="short").status_code == 422
    assert register(client, email="not-an-email").status_code == 422
    assert register(client, name="   ").status_code == 422


def test_login_success_and_failures_are_indistinguishable(client):
    register(client)
    client.cookies.clear()
    wrong_pw = client.post("/api/auth/login", json={"email": "a@example.com", "password": "nope-nope-1"})
    unknown = client.post("/api/auth/login", json={"email": "ghost@example.com", "password": "nope-nope-1"})
    assert wrong_pw.status_code == unknown.status_code == 401
    assert wrong_pw.json() == unknown.json()
    ok = client.post("/api/auth/login", json={"email": "A@example.com", "password": "correct-horse-1"})
    assert ok.status_code == 200


def test_me_requires_authentication(client):
    assert client.get("/api/auth/me").status_code == 401
    register(client)
    me = client.get("/api/auth/me")
    assert me.status_code == 200 and me.json()["name"] == "Alice"


def test_logout_clears_session(client):
    register(client)
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_tampered_cookie_is_rejected(client):
    register(client)
    client.cookies.set("ourframes_session", "not-a-real-token")
    assert client.get("/api/auth/me").status_code == 401


def test_cross_site_write_is_rejected_but_same_site_allowed(client):
    payload = {"name": "Eve", "email": "eve@example.com", "password": "correct-horse-1"}
    evil = client.post("/api/auth/register", json=payload, headers={"Origin": "https://evil.example"})
    assert evil.status_code == 403
    good = client.post("/api/auth/register", json=payload, headers={"Origin": "http://localhost:3000"})
    assert good.status_code == 201


def test_audit_log_never_contains_secrets(client, db_session):
    register(client, password="correct-horse-1")
    logs = db_session.scalars(select(AuditLog)).all()
    assert [log.action for log in logs] == ["user.registered"]
    assert all("correct-horse-1" not in str(log.detail) for log in logs)
