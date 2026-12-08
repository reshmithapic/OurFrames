"""Nobody sees photos before their own face scan: the organizer's album is locked until they scan."""
import pytest

from app.core.config import get_settings
from app.services import membership_service, scan_gate
from tests.conftest import fake_face, make_client, register
from tests.test_matching import IMG, join, register_selfie, setup_plan, upload_all
from tests.test_photos import make_image, upload


@pytest.fixture()
def locked_trip(client, fake_engine, monkeypatch):
    """A trip with photos, uploaded while the lock was off; then the lock is switched on."""
    register(client)
    trip = client.post("/api/trips", json={"title": "Goa"}).json()["id"]
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    monkeypatch.setattr(get_settings(), "require_scan_for_album", True)
    return trip, ids


def locked(c, trip, ids):
    msg = scan_gate.SCAN_REQUIRED_MESSAGE
    for method, url in [
        ("get", f"/api/trips/{trip}/photos"),
        ("post", f"/api/trips/{trip}/photos/process"),
        ("get", f"/api/trips/{trip}/photos/download"),
    ]:
        r = getattr(c, method)(url)
        assert r.status_code == 403 and r.json()["detail"] == msg, (method, url, r.status_code)
    r = upload(c, trip, [("n.png", make_image(color=(5, 5, 5)), "image/png")])
    assert r.status_code == 403
    for pid in ids.values():
        assert c.get(f"/api/photos/{pid}/thumbnail").status_code == 404
        assert c.get(f"/api/photos/{pid}/image").status_code == 404
        assert c.delete(f"/api/photos/{pid}").status_code == 404
        assert c.put(f"/api/photos/{pid}/favourite").status_code == 404


def test_organizer_sees_nothing_before_the_scan(client, locked_trip):
    trip, ids = locked_trip
    locked(client, trip, ids)
    assert client.get(f"/api/trips/{trip}").json()["photo_count"] == 3  # a count only, never a photo
    assert client.get(f"/api/trips/{trip}/me/photos").json()["items"] == []


def test_consent_alone_does_not_unlock(client, locked_trip):
    trip, ids = locked_trip
    client.post(f"/api/trips/{trip}/me/consent", json={"version": "1.0"})
    locked(client, trip, ids)


def test_scan_unlocks_the_album_for_the_organizer_but_my_photos_stay_personal(client, locked_trip, fake_engine):
    trip, ids = locked_trip
    register_selfie(client, trip, fake_engine)
    assert client.get(f"/api/trips/{trip}/photos").status_code == 200
    assert client.get(f"/api/photos/{ids['other']}/image").status_code == 200  # the organizer sees the whole album
    assert client.get(f"/api/trips/{trip}/photos/download").status_code == 200
    # ...but the personal gallery holds only the photos that match the scanned face
    mine = client.get(f"/api/trips/{trip}/me/photos").json()
    assert [i["photo"]["id"] for i in mine["items"]] == [ids["same"]]
    assert upload(client, trip, [("n.png", make_image(color=(5, 5, 5)), "image/png")]).status_code == 200


def test_removing_the_scan_or_withdrawing_locks_again(client, locked_trip, fake_engine):
    trip, ids = locked_trip
    register_selfie(client, trip, fake_engine)
    client.delete(f"/api/trips/{trip}/me/selfies")
    locked(client, trip, ids)
    register_selfie(client, trip, fake_engine)
    assert client.get(f"/api/trips/{trip}/photos").status_code == 200
    client.delete(f"/api/trips/{trip}/me/consent")
    locked(client, trip, ids)


def test_members_are_unaffected_and_outsiders_still_get_404(client, locked_trip, fake_engine, db_session):
    trip, ids = locked_trip
    bob = join(client, trip, db_session)
    assert bob.get(f"/api/photos/{ids['same']}/image").status_code == 404  # no scan, no matches: nothing
    register_selfie(bob, trip, fake_engine)
    assert bob.get(f"/api/photos/{ids['same']}/image").status_code == 200  # his own matched photo
    assert bob.get(f"/api/photos/{ids['other']}/image").status_code == 404
    eve = make_client(db_session)
    register(eve, email="eve@example.com", name="Eve")
    assert eve.get(f"/api/trips/{trip}/photos").status_code == 404


def test_the_consent_version_constant_matches(client):
    assert scan_gate._CONSENT_VERSION == membership_service.CONSENT_VERSION


def test_policy_can_be_switched_off(client, fake_engine, monkeypatch):
    register(client)
    trip = client.post("/api/trips", json={"title": "T"}).json()["id"]
    monkeypatch.setattr(get_settings(), "require_scan_for_album", False)
    assert client.get(f"/api/trips/{trip}/photos").status_code == 200
