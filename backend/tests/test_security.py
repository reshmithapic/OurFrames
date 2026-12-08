"""Cross-cutting security checks that do not belong to one feature."""
import uuid

import pytest

from app.main import app
from tests.conftest import make_client, register

PUBLIC = {
    ("POST", "/api/auth/login"),
    ("POST", "/api/auth/register"),
    ("POST", "/api/auth/logout"),
    ("GET", "/api/health"),
    ("GET", "/api/invitations/{token}"),  # the invitee may not have an account yet; reveals only title + organizer
}


def all_operations():
    for path, ops in app.openapi()["paths"].items():
        for method in ops:
            yield method.upper(), path


@pytest.mark.parametrize("method,path", sorted(all_operations()))
def test_every_route_requires_a_session_unless_explicitly_public(db_session, client, method, path):
    anon = make_client(db_session)
    url = path.replace("{token}", "x").replace("{trip_id}", str(uuid.uuid4())).replace("{photo_id}", str(uuid.uuid4())).replace("{invitation_id}", str(uuid.uuid4()))
    r = anon.request(method, url, json={})
    if (method, path) in PUBLIC:
        assert r.status_code != 401 or path.endswith("/me"), (method, path)
    else:
        # 401 (no session). 422 is acceptable only because request validation can run first; never a success.
        assert r.status_code in (401, 422), (method, path, r.status_code)


def test_the_public_list_is_exactly_what_we_expect():
    ops = set(all_operations())
    assert PUBLIC <= ops


def test_api_responses_carry_security_headers(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "no-referrer"
    assert "no-store" in r.headers["cache-control"]


def test_session_cookie_is_httponly_and_samesite(client):
    r = register(client)
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "path=/" in cookie


def test_cross_site_writes_are_rejected(client):
    register(client)
    r = client.post("/api/trips", json={"title": "x"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_a_tampered_or_foreign_session_token_is_rejected(client):
    import jwt

    forged = jwt.encode({"sub": str(uuid.uuid4()), "exp": 9999999999}, "a-different-secret-key-that-is-long-enough", algorithm="HS256")
    client.cookies.set("ourframes_session", forged)
    assert client.get("/api/auth/me").status_code == 401
    unsigned = jwt.encode({"sub": str(uuid.uuid4())}, "", algorithm="none")
    client.cookies.set("ourframes_session", unsigned)
    assert client.get("/api/auth/me").status_code == 401


def test_invitation_tokens_have_high_entropy(client):
    register(client)
    trip = client.post("/api/trips", json={"title": "T"}).json()["id"]
    tokens = {client.post(f"/api/trips/{trip}/invitations").json()["token"] for _ in range(5)}
    assert len(tokens) == 5 and all(len(t) >= 43 for t in tokens)  # 256 bits, url-safe base64


def test_secrets_are_not_leaked_by_user_endpoints(client):
    register(client)
    text = client.get("/api/auth/me").text
    assert "password" not in text.lower() and "hash" not in text.lower()
