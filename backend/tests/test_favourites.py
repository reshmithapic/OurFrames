import uuid

from sqlalchemy import func, select

from app.models.favourite import Favourite
from tests.conftest import make_client, register
from tests.test_matching import (
    IMG, join, my, register_selfie, setup_plan, trip, upload_all,  # noqa: F401 (trip is a fixture)
)


def fav(c, pid, on=True):
    return (c.put if on else c.delete)(f"/api/photos/{pid}/favourite")


def setup(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    return ids, bob


def test_favourite_and_unfavourite_is_idempotent(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    assert fav(bob, ids["same"]).status_code == 204
    assert fav(bob, ids["same"]).status_code == 204  # twice: still one row
    assert db_session.scalar(select(func.count(Favourite.id))) == 1
    items = my(bob, trip)["items"]
    assert items[0]["photo"]["is_favourite"] is True
    assert fav(bob, ids["same"], on=False).status_code == 204
    assert fav(bob, ids["same"], on=False).status_code == 204
    assert my(bob, trip)["items"][0]["photo"]["is_favourite"] is False


def test_favourites_filter_and_counts(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    assert my(bob, trip)["counts"]["favourites"] == 0
    fav(bob, ids["same"])
    page = bob.get(f"/api/trips/{trip}/me/photos?status=confirmed&favourites=true").json()
    assert [i["photo"]["id"] for i in page["items"]] == [ids["same"]] and page["total"] == 1
    assert page["counts"]["favourites"] == 1
    fav(bob, ids["same"], on=False)
    assert bob.get(f"/api/trips/{trip}/me/photos?favourites=true").json()["items"] == []


def test_cannot_favourite_photos_you_cannot_see(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    assert fav(bob, ids["other"]).status_code == 404  # not matched to Bob
    outsider = make_client(db_session)
    register(outsider, email="eve@example.com", name="Eve")
    assert fav(outsider, ids["same"]).status_code == 404
    assert make_client(db_session).put(f"/api/photos/{ids['same']}/favourite").status_code == 404
    assert fav(bob, str(uuid.uuid4())).status_code == 404
    assert db_session.scalar(select(func.count(Favourite.id))) == 0


def test_favourites_are_private_per_member(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    register_selfie(client, trip, fake_engine)  # Alice (organizer) is matched to the same photos too
    fav(bob, ids["same"])
    alice_view = {i["photo"]["id"]: i["photo"]["is_favourite"] for i in my(client, trip)["items"]}
    assert alice_view[ids["same"]] is False
    fav(client, ids["same"])
    assert my(bob, trip)["items"][0]["photo"]["is_favourite"] is True
    assert db_session.scalar(select(func.count(Favourite.id))) == 2


def test_organizer_can_favourite_album_photos_and_filter(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    assert fav(client, ids["other"]).status_code == 204  # whole album is visible to the organizer
    page = client.get(f"/api/trips/{trip}/photos?favourites=true").json()
    assert [i["id"] for i in page["items"]] == [ids["other"]] and page["total"] == 1
    allp = {i["id"]: i["is_favourite"] for i in client.get(f"/api/trips/{trip}/photos").json()["items"]}
    assert allp[ids["other"]] is True and allp[ids["same"]] is False


def test_rejecting_a_photo_removes_the_favourite(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    fav(bob, ids["same"])
    bob.put(f"/api/trips/{trip}/me/photos/{ids['same']}/decision", json={"decision": "reject"})
    assert db_session.scalar(select(func.count(Favourite.id))) == 0


def test_withdrawing_consent_removes_member_favourites(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    fav(bob, ids["same"])
    fav(bob, ids["maybe"])
    bob.delete(f"/api/trips/{trip}/me/consent")
    assert db_session.scalar(select(func.count(Favourite.id))) == 0


def test_organizer_favourites_survive_withdrawal(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    register_selfie(client, trip, fake_engine)
    fav(client, ids["other"])
    client.delete(f"/api/trips/{trip}/me/consent")
    assert db_session.scalar(select(func.count(Favourite.id))) == 1  # album access is independent of biometric consent


def test_a_photo_that_stops_matching_loses_its_favourite(client, trip, fake_engine, db_session):
    from app.models.photo import Photo
    from tests.test_matching import emb
    from tests.conftest import fake_face

    ids, bob = setup(client, trip, fake_engine, db_session)
    fav(bob, ids["same"])
    fake_engine.plan[IMG["same"]] = [fake_face(emb=emb(0.0))]
    db_session.execute(Photo.__table__.update().values(processing_status="failed"))
    db_session.commit()
    client.post(f"/api/trips/{trip}/photos/process")
    assert db_session.scalar(select(func.count(Favourite.id))) == 0


def test_deleting_photo_or_trip_deletes_favourites(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    fav(bob, ids["same"])
    fav(bob, ids["maybe"])
    client.delete(f"/api/photos/{ids['same']}")
    assert db_session.scalar(select(func.count(Favourite.id))) == 1
    client.delete(f"/api/trips/{trip}")
    assert db_session.scalar(select(func.count(Favourite.id))) == 0
