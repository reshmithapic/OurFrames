import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models.trip_member import TripMember
from app.models.user import User
from tests.conftest import register


def _second_user(db_session, email="b@example.com", name="Bob") -> TestClient:
    other = TestClient(app)
    assert register(other, email=email, name=name).status_code == 201
    return other


def _create_trip(c, title="Goa Trip", **extra):
    return c.post("/api/trips", json={"title": title, **extra})


def test_creating_a_trip_needs_an_account_but_viewing_does_not(client):
    assert client.get("/api/trips").json() == []  # a guest has simply no trips
    assert client.get("/api/dashboard").status_code == 200
    assert client.post("/api/trips", json={"title": "x"}).status_code == 401  # guests cannot organize
    register(client)
    assert client.post("/api/trips", json={"title": "x"}).status_code == 201


def test_create_trip_makes_creator_organizer_and_member(client, db_session):
    register(client)
    r = _create_trip(client, description="  Beach week ", start_date="2026-01-10", end_date="2026-01-15")
    assert r.status_code == 201
    trip = r.json()
    assert trip["my_role"] == "organizer" and trip["member_count"] == 1
    assert trip["description"] == "Beach week"
    members = db_session.scalars(select(TripMember)).all()
    assert len(members) == 1 and members[0].role == "organizer"


def test_trip_validation(client):
    register(client)
    assert _create_trip(client, title="   ").status_code == 422
    assert _create_trip(client, start_date="2026-02-02", end_date="2026-02-01").status_code == 422
    assert _create_trip(client, title="x" * 121).status_code == 422


def test_list_shows_only_my_trips(client, db_session):
    register(client)
    other = _second_user(db_session)
    _create_trip(client, title="Mine")
    _create_trip(other, title="Theirs")
    titles = [t["title"] for t in client.get("/api/trips").json()]
    assert titles == ["Mine"]


def test_non_member_cannot_see_or_change_a_trip(client, db_session):
    register(client)
    trip_id = _create_trip(client).json()["id"]
    outsider = _second_user(db_session)
    assert outsider.get(f"/api/trips/{trip_id}").status_code == 404  # existence not leaked
    assert outsider.put(f"/api/trips/{trip_id}", json={"title": "hacked"}).status_code == 404
    assert outsider.delete(f"/api/trips/{trip_id}").status_code == 404
    assert client.get(f"/api/trips/{trip_id}").json()["title"] == "Goa Trip"


def test_member_can_view_but_not_manage_and_does_not_see_member_list(client, db_session):
    register(client)
    trip_id = _create_trip(client).json()["id"]
    member_client = _second_user(db_session)
    bob = db_session.scalar(select(User).where(User.name == "Bob"))
    db_session.add(TripMember(trip_id=uuid.UUID(trip_id), user_id=bob.id, role="member"))
    db_session.commit()

    view = member_client.get(f"/api/trips/{trip_id}")
    assert view.status_code == 200
    assert view.json()["my_role"] == "member" and view.json()["members"] is None
    assert member_client.put(f"/api/trips/{trip_id}", json={"title": "nope"}).status_code == 403
    assert member_client.delete(f"/api/trips/{trip_id}").status_code == 403

    organizer_view = client.get(f"/api/trips/{trip_id}").json()
    assert organizer_view["member_count"] == 2
    assert {m["name"] for m in organizer_view["members"]} == {"Alice", "Bob"}


def test_organizer_update_validates_resulting_date_range(client):
    register(client)
    trip_id = _create_trip(client, start_date="2026-03-10").json()["id"]
    bad = client.put(f"/api/trips/{trip_id}", json={"end_date": "2026-03-01"})
    assert bad.status_code == 422
    ok = client.put(f"/api/trips/{trip_id}", json={"title": "Goa 2026", "end_date": "2026-03-12"})
    assert ok.status_code == 200 and ok.json()["title"] == "Goa 2026"


def test_delete_trip_removes_memberships(client, db_session):
    register(client)
    trip_id = _create_trip(client).json()["id"]
    assert client.delete(f"/api/trips/{trip_id}").status_code == 204
    assert client.get(f"/api/trips/{trip_id}").status_code == 404
    assert db_session.scalars(select(TripMember)).all() == []


def test_dashboard_counts(client):
    register(client)
    _create_trip(client, title="Past", start_date="2020-01-01", end_date="2020-01-05")
    _create_trip(client, title="Open ended")
    stats = client.get("/api/dashboard").json()
    assert stats["total_trips"] == 2
    assert stats["active_trips"] == 1  # the finished trip is not active
    assert stats["total_participants"] == 1
    assert stats["total_photos"] == 0
    assert len(stats["recent_trips"]) == 2
