import math
import uuid

import pytest
from sqlalchemy import func, select

from app.models.photo import Photo
from app.models.photo_match import PhotoMatch
from app.models.trip_member import TripMember
from tests.conftest import fake_face, make_client, register
from tests.test_photos import make_image, upload

SELFIE = (1.0, 0.0)


def emb(cos: float):
    """A unit vector whose cosine similarity with SELFIE is `cos`."""
    return (cos, math.sqrt(1 - cos * cos))


IMG = {name: make_image(color=c) for name, c in {"same": (10, 0, 0), "maybe": (20, 0, 0), "other": (30, 0, 0)}.items()}


def setup_plan(engine):
    engine.plan = {
        IMG["same"]: [fake_face(emb=emb(0.95))],
        IMG["maybe"]: [fake_face(0.1, emb=emb(0.42)), fake_face(0.6, emb=emb(0.0))],  # best face is 0.42
        IMG["other"]: [fake_face(emb=emb(0.1))],
    }


def upload_all(client, trip):
    ids = {}
    for name, data in IMG.items():
        r = upload(client, trip, [(f"{name}.png", data, "image/png")])
        ids[name] = r.json()["results"][0]["photo"]["id"]
    return ids


def join(client, trip, db_session, email="bob@example.com", name="Bob"):
    token = client.post(f"/api/trips/{trip}/invitations").json()["token"]
    c = make_client(db_session)
    register(c, email=email, name=name)
    c.post(f"/api/invitations/{token}/accept")
    return c


def register_selfie(c, trip, engine):
    c.post(f"/api/trips/{trip}/me/consent", json={"version": "1.0"})
    engine.faces = [fake_face(emb=SELFIE)]
    r = c.post(f"/api/trips/{trip}/me/selfies", files={"file": ("s.png", make_image(size=(600, 600), color=(99, 9, 9)), "image/png")})
    assert r.status_code == 201, r.text
    return r


@pytest.fixture()
def trip(client):
    register(client)
    return client.post("/api/trips", json={"title": "Goa"}).json()["id"]


def my(c, trip, status="confirmed"):
    return c.get(f"/api/trips/{trip}/me/photos?status={status}").json()


def test_late_joiner_is_matched_against_existing_photos(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)  # photos first, nobody registered yet
    assert db_session.scalar(select(func.count(PhotoMatch.id))) == 0
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    conf, unc = my(bob, trip), my(bob, trip, "uncertain")
    assert [i["photo"]["id"] for i in conf["items"]] == [ids["same"]]
    assert [i["photo"]["id"] for i in unc["items"]] == [ids["maybe"]]
    assert conf["counts"] == {"confirmed": 1, "uncertain": 1, "favourites": 0}


def test_new_uploads_are_matched_against_registered_members(client, trip, fake_engine):
    setup_plan(fake_engine)
    register_selfie(client, trip, fake_engine)  # the organizer is a member too
    ids = upload_all(client, trip)
    assert [i["photo"]["id"] for i in my(client, trip)["items"]] == [ids["same"]]
    assert [i["photo"]["id"] for i in my(client, trip, "uncertain")["items"]] == [ids["maybe"]]


def test_member_sees_only_their_photos_organizer_sees_all(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    for name, expected in {"same": 200, "maybe": 200, "other": 404}.items():
        assert bob.get(f"/api/photos/{ids[name]}/thumbnail").status_code == expected, name
        assert bob.get(f"/api/photos/{ids[name]}/image").status_code == expected, name
        assert client.get(f"/api/photos/{ids[name]}/image").status_code == 200  # organizer: whole album
    assert bob.get(f"/api/trips/{trip}/photos").status_code == 403  # the album list stays organizer-only
    assert bob.delete(f"/api/photos/{ids['same']}").status_code == 403


def test_rejecting_hides_the_photo_and_sticks_through_rematching(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    r = bob.put(f"/api/trips/{trip}/me/photos/{ids['same']}/decision", json={"decision": "reject"})
    assert r.status_code == 204
    assert bob.get(f"/api/photos/{ids['same']}/image").status_code == 404
    assert my(bob, trip)["items"] == []
    # Re-matching in both directions must not bring it back.
    bob.post(f"/api/trips/{trip}/me/selfies", files={"file": ("s.png", make_image(size=(600, 601), color=(98, 9, 9)), "image/png")})
    client.post(f"/api/trips/{trip}/photos/process")
    db_session.execute(Photo.__table__.update().values(processing_status="failed"))
    db_session.commit()
    client.post(f"/api/trips/{trip}/photos/process")
    row = db_session.scalars(select(PhotoMatch).where(PhotoMatch.photo_id == uuid.UUID(ids["same"]))).one()
    assert (row.status, row.user_decided) == ("rejected", True)
    assert bob.get(f"/api/photos/{ids['same']}/image").status_code == 404


def test_confirming_an_uncertain_match_makes_it_stay_confirmed(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    assert bob.put(f"/api/trips/{trip}/me/photos/{ids['maybe']}/decision", json={"decision": "confirm"}).status_code == 204
    assert my(bob, trip)["counts"] == {"confirmed": 2, "uncertain": 0, "favourites": 0}
    # The photo is reprocessed and its score now falls below the threshold: the member's decision wins.
    fake_engine.plan[IMG["maybe"]] = [fake_face(emb=emb(0.0))]
    db_session.execute(Photo.__table__.update().values(processing_status="failed"))
    db_session.commit()
    client.post(f"/api/trips/{trip}/photos/process")
    assert my(bob, trip)["counts"]["confirmed"] == 2


def test_automatic_match_disappears_if_the_photo_no_longer_matches(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    fake_engine.plan[IMG["same"]] = [fake_face(emb=emb(0.0))]
    db_session.execute(Photo.__table__.update().values(processing_status="failed"))
    db_session.commit()
    client.post(f"/api/trips/{trip}/photos/process")
    assert ids["same"] not in [i["photo"]["id"] for i in my(bob, trip)["items"]]


def test_matches_never_cross_trips(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    upload_all(client, trip)
    trip2 = client.post("/api/trips", json={"title": "Other trip"}).json()["id"]
    # The same person registers in the second trip with the identical face.
    register_selfie(client, trip2, fake_engine)
    assert my(client, trip2)["items"] == []  # trip 2 has no photos; trip 1's photos must not leak in
    register_selfie(client, trip, fake_engine)
    rows = db_session.execute(
        select(PhotoMatch, Photo.trip_id, TripMember.trip_id).join(Photo, Photo.id == PhotoMatch.photo_id).join(TripMember, TripMember.id == PhotoMatch.member_id)
    ).all()
    assert rows and all(p == m for _, p, m in rows)
    assert my(client, trip2)["counts"] == {"confirmed": 0, "uncertain": 0, "favourites": 0}


def test_withdrawing_consent_deletes_matches(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    assert db_session.scalar(select(func.count(PhotoMatch.id))) == 2
    bob.delete(f"/api/trips/{trip}/me/consent")
    assert db_session.scalar(select(func.count(PhotoMatch.id))) == 0
    assert bob.get(f"/api/photos/{ids['same']}/image").status_code == 404


def test_deleting_selfies_deletes_matches(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    upload_all(client, trip)
    register_selfie(client, trip, fake_engine)
    assert db_session.scalar(select(func.count(PhotoMatch.id))) == 2
    client.delete(f"/api/trips/{trip}/me/selfies")
    assert db_session.scalar(select(func.count(PhotoMatch.id))) == 0


def test_deleting_a_photo_or_trip_deletes_matches(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    register_selfie(client, trip, fake_engine)
    client.delete(f"/api/photos/{ids['same']}")
    assert db_session.scalar(select(func.count(PhotoMatch.id))) == 1
    client.delete(f"/api/trips/{trip}")
    assert db_session.scalar(select(func.count(PhotoMatch.id))) == 0


def test_decision_endpoint_is_scoped_to_the_members_own_matches(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    url = lambda pid: f"/api/trips/{trip}/me/photos/{pid}/decision"  # noqa: E731
    assert bob.put(url(ids["other"]), json={"decision": "confirm"}).status_code == 404  # not matched to Bob
    assert client.put(url(ids["same"]), json={"decision": "reject"}).status_code == 404  # Alice has no match there
    outsider = make_client(db_session)
    register(outsider, email="eve@example.com", name="Eve")
    assert outsider.put(url(ids["same"]), json={"decision": "confirm"}).status_code == 404
    assert outsider.get(f"/api/trips/{trip}/me/photos").status_code == 404
    assert bob.put(url(ids["same"]), json={"decision": "bogus"}).status_code == 422


def test_scores_and_embeddings_are_never_exposed(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    upload_all(client, trip)
    register_selfie(client, trip, fake_engine)
    text = client.get(f"/api/trips/{trip}/me/photos").text + client.get(f"/api/trips/{trip}/me/photos?status=uncertain").text
    assert "score" not in text and "embedding" not in text and "0.95" not in text and "processing_error" in text
