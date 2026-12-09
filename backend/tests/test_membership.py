import io
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from PIL import Image
from sqlalchemy import func, select

from app.ai.face_engine import BoundingBox, DetectedFace
from app.models.invitation import TripInvitation
from app.models.member_face import MemberFace
from app.models.trip_member import TripMember
from tests.conftest import fake_face, make_client, register
from tests.test_photos import make_image

NOTICE_VERSION = "1.0"


@pytest.fixture()
def trip(client):
    register(client)  # Alice, organizer
    return client.post("/api/trips", json={"title": "Goa"}).json()["id"]


def invite(client, trip):
    r = client.post(f"/api/trips/{trip}/invitations")
    assert r.status_code == 201
    return r.json()


def bob(db_session):
    c = make_client(db_session)
    register(c, email="bob@example.com", name="Bob")
    return c


def selfie(c, trip, data=None):
    return c.post(f"/api/trips/{trip}/me/selfies", files={"file": ("me.png", data or make_image(size=(600, 600)), "image/png")})


def consent(c, trip, version=NOTICE_VERSION):
    return c.post(f"/api/trips/{trip}/me/consent", json={"version": version})


# ---- invitations -------------------------------------------------------------------------------

def test_invitation_expiry_choices(client, trip):
    def days_left(body):
        r = client.post(f"/api/trips/{trip}/invitations", json=body)
        assert r.status_code == 201
        delta = datetime.fromisoformat(r.json()["expires_at"].replace("Z", "+00:00")) - datetime.now(timezone.utc)
        return round(delta.total_seconds() / 86400)

    assert days_left({}) == 7
    for d in (14, 21, 28):
        assert days_left({"days": d}) == d
    assert client.post(f"/api/trips/{trip}/invitations", json={"days": 10}).status_code == 422


def test_only_organizer_manages_invitations(client, trip, db_session):
    b = bob(db_session)
    assert b.post(f"/api/trips/{trip}/invitations").status_code == 404  # not a member: existence hidden
    token = invite(client, trip)["token"]
    b.post(f"/api/invitations/{token}/accept")
    assert b.post(f"/api/trips/{trip}/invitations").status_code == 403  # member, not organizer
    assert b.get(f"/api/trips/{trip}/invitations").status_code == 403


def test_token_is_stored_hashed_only(client, trip, db_session):
    token = invite(client, trip)["token"]
    row = db_session.scalars(select(TripInvitation)).one()
    assert token not in row.token_hash and len(row.token_hash) == 64
    listing = client.get(f"/api/trips/{trip}/invitations")
    assert token not in listing.text and listing.json()[0]["status"] == "active"


def test_preview_is_public_and_minimal(client, trip, db_session):
    token = invite(client, trip)["token"]
    anon = make_client(db_session)
    r = anon.get(f"/api/invitations/{token}")
    assert r.status_code == 200
    assert r.json() == {"trip_title": "Goa", "organizer_name": "Alice", "already_member": False}


def test_join_flow_and_double_join_is_harmless(client, trip, db_session):
    token = invite(client, trip)["token"]
    b = bob(db_session)
    r = b.post(f"/api/invitations/{token}/accept")
    assert r.status_code == 200 and r.json() == {"trip_id": trip, "already_member": False}
    assert b.post(f"/api/invitations/{token}/accept").json()["already_member"] is True
    assert db_session.scalar(select(func.count(TripMember.id))) == 2
    assert b.get(f"/api/trips/{trip}").json()["my_role"] == "member"


def test_accept_needs_a_verified_phone(client, trip, db_session):
    token = invite(client, trip)["token"]
    guest = make_client(db_session)
    assert guest.post(f"/api/invitations/{token}/accept").status_code == 403
    guest.put("/api/auth/me", json={"name": "Zed", "phone": "9876543210"})
    assert guest.post(f"/api/invitations/{token}/accept").status_code == 403
    assert guest.post("/api/auth/otp/verify", json={"code": "000000"}).status_code == 422
    assert guest.post("/api/auth/otp/verify", json={"code": "123456"}).json()["phone_verified"] is True
    assert guest.post(f"/api/invitations/{token}/accept").status_code == 200


def test_bad_expired_and_revoked_links_look_identical(client, trip, db_session):
    good = invite(client, trip)
    expired = invite(client, trip)
    db_session.execute(
        TripInvitation.__table__.update()
        .where(TripInvitation.id == uuid.UUID(expired["id"]))
        .values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
    )
    db_session.commit()
    assert client.delete(f"/api/trips/{trip}/invitations/{good['id']}").status_code == 204
    b = bob(db_session)
    bodies = set()
    for token in (good["token"], expired["token"], "not-a-real-token"):
        r = b.post(f"/api/invitations/{token}/accept")
        assert r.status_code == 404
        bodies.add(r.text)
        assert b.get(f"/api/invitations/{token}").status_code == 404
    assert len(bodies) == 1
    statuses = {i["id"]: i["status"] for i in client.get(f"/api/trips/{trip}/invitations").json()}
    assert statuses == {good["id"]: "revoked", expired["id"]: "expired"}


def test_deleting_the_trip_removes_invitations(client, trip, db_session):
    invite(client, trip)
    client.delete(f"/api/trips/{trip}")
    assert db_session.scalar(select(func.count(TripInvitation.id))) == 0


# ---- consent and selfies -----------------------------------------------------------------------

def test_selfie_requires_consent(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face()]
    r = selfie(client, trip)
    assert r.status_code == 403 and "consent" in r.json()["detail"].lower()
    assert db_session.scalar(select(func.count(MemberFace.id))) == 0


def test_consent_must_match_current_notice_version(client, trip):
    assert consent(client, trip, "0.1").status_code == 422
    r = consent(client, trip)
    assert r.status_code == 200 and r.json()["consent_current"] is True
    assert client.get(f"/api/trips/{trip}/me/face").json()["notice"]["version"] == NOTICE_VERSION


def test_organizer_can_register_a_selfie_too(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face(emb=(1.0, 0.0))]
    consent(client, trip)
    r = selfie(client, trip)
    assert r.status_code == 201 and r.json() == {"selfie_count": 1}
    row = db_session.scalars(select(MemberFace)).one()
    assert row.embedding == [1.0, 0.0] and row.model_version == "fake:test"


def test_selfie_rejections(client, trip, fake_engine, db_session):
    consent(client, trip)
    fake_engine.faces = []
    assert "No face" in selfie(client, trip).json()["detail"]
    fake_engine.faces = [fake_face(0.1), fake_face(0.6)]
    assert "More than one" in selfie(client, trip).json()["detail"]
    tiny = DetectedFace(BoundingBox(0.1, 0.1, 0.12, 0.14), 0.9, [1.0, 0.0])  # 0.02 * 600px = 12px
    fake_engine.faces = [tiny]
    assert "too small" in selfie(client, trip).json()["detail"]
    fake_engine.faces = [fake_face()]
    assert selfie(client, trip, b"not an image").status_code == 422
    assert db_session.scalar(select(func.count(MemberFace.id))) == 0


def test_selfie_limit_and_reset(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face()]
    consent(client, trip)
    for _ in range(6):
        assert selfie(client, trip).status_code == 201
    assert selfie(client, trip).status_code == 422
    assert client.delete(f"/api/trips/{trip}/me/selfies").status_code == 204
    assert client.get(f"/api/trips/{trip}/me/face").json()["selfie_count"] == 0


def test_withdrawing_consent_deletes_templates_and_blocks_new_ones(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face()]
    consent(client, trip)
    selfie(client, trip)
    r = client.delete(f"/api/trips/{trip}/me/consent")
    assert r.json()["consent_status"] == "withdrawn" and r.json()["selfie_count"] == 0
    assert db_session.scalar(select(func.count(MemberFace.id))) == 0
    assert selfie(client, trip).status_code == 403
    assert consent(client, trip).json()["consent_current"] is True  # can opt back in


def test_members_only_affect_their_own_templates(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face()]
    consent(client, trip)
    selfie(client, trip)
    b = bob(db_session)
    b.post(f"/api/invitations/{invite(client, trip)['token']}/accept")
    assert b.get(f"/api/trips/{trip}/me/face").json()["selfie_count"] == 0
    b.delete(f"/api/trips/{trip}/me/consent")
    assert client.get(f"/api/trips/{trip}/me/face").json()["selfie_count"] == 1  # Alice untouched


def test_non_members_cannot_touch_face_endpoints(client, trip, db_session):
    b = bob(db_session)
    for method, url in [("get", f"/api/trips/{trip}/me/face"), ("delete", f"/api/trips/{trip}/me/consent"),
                        ("delete", f"/api/trips/{trip}/me/selfies")]:
        assert getattr(b, method)(url).status_code == 404


def test_organizer_sees_registration_flag_but_never_templates(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face(emb=(0.123456, 0.654321))]
    consent(client, trip)
    selfie(client, trip)
    detail = client.get(f"/api/trips/{trip}")
    assert detail.json()["members"][0]["has_selfie"] is True
    assert "embedding" not in detail.text and "0.123456" not in detail.text
    assert "0.123456" not in client.get(f"/api/trips/{trip}/me/face").text


def test_leaving_data_cascades_with_trip(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face()]
    consent(client, trip)
    selfie(client, trip)
    client.delete(f"/api/trips/{trip}")
    assert db_session.scalar(select(func.count(MemberFace.id))) == 0
