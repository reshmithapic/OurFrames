"""Cross-cutting security checks that do not belong to one feature."""
import uuid

import pytest

from app.main import app
from tests.conftest import make_client, register

def all_operations():
    for path, ops in app.openapi()["paths"].items():
        for method in ops:
            yield method.upper(), path


@pytest.mark.parametrize("method,path", sorted(all_operations()))
def test_no_route_leaks_data_to_a_guest_with_no_membership(db_session, client, method, path):
    """There is no login, so every visitor is a guest. A guest that belongs to nothing must never get trip/photo data."""
    guest = make_client(db_session)
    url = path.replace("{token}", "x").replace("{trip_id}", str(uuid.uuid4())).replace("{photo_id}", str(uuid.uuid4())).replace("{invitation_id}", str(uuid.uuid4()))
    r = guest.request(method, url, json={})
    assert r.status_code != 500, (method, path)
    if "{" in path and "/auth" not in path and "/health" not in path and path != "/api/invitations/{token}":
        assert r.status_code in (404, 422), (method, path, r.status_code)


def test_api_responses_carry_security_headers(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["referrer-policy"] == "no-referrer"
    assert "no-store" in r.headers["cache-control"]


def test_session_cookie_is_httponly_and_samesite(client):
    r = client.get("/api/auth/me")
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "path=/" in cookie


def test_cross_site_writes_are_rejected(client):
    register(client)
    r = client.post("/api/trips", json={"title": "x"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_a_tampered_or_foreign_session_token_just_becomes_a_new_guest(client):
    import jwt

    me = register(client).json()
    forged = jwt.encode({"sub": me["id"], "exp": 9999999999}, "a-different-secret-key-that-is-long-enough", algorithm="HS256")
    client.cookies.set("ourframes_session", forged)
    again = client.get("/api/auth/me")
    assert again.status_code == 200 and again.json()["id"] != me["id"]  # not impersonation: a fresh guest


def test_invitation_tokens_have_high_entropy(client):
    register(client)
    trip = client.post("/api/trips", json={"title": "T"}).json()["id"]
    tokens = {client.post(f"/api/trips/{trip}/invitations").json()["token"] for _ in range(5)}
    assert len(tokens) == 5 and all(len(t) >= 12 for t in tokens)  # 72 bits, url-safe base64


def test_secrets_are_not_leaked_by_user_endpoints(client):
    register(client)
    text = client.get("/api/auth/me").text
    assert "password" not in text.lower() and "hash" not in text.lower()
