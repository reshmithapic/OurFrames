import uuid

from tests.conftest import make_client, register
from tests.test_photos import make_image


def _trip(client):
    register(client)
    return client.post("/api/trips", json={"title": "Wedding"}).json()["id"]


def _png(name="a.png"):
    return [("files", (name, make_image("PNG"), "image/png"))]


def test_create_nested_folders_and_list(client):
    trip = _trip(client)
    a = client.post(f"/api/trips/{trip}/folders", json={"name": "  Day   1 "})
    assert a.status_code == 201 and a.json()["name"] == "Day 1"
    b = client.post(f"/api/trips/{trip}/folders", json={"name": "Beach", "parent_id": a.json()["id"]})
    assert b.json()["parent_id"] == a.json()["id"]
    listing = client.get(f"/api/trips/{trip}/folders").json()
    assert sorted(f["name"] for f in listing["folders"]) == ["Beach", "Day 1"] and listing["root_photo_count"] == 0
    assert client.post(f"/api/trips/{trip}/folders", json={"name": "day 1"}).status_code == 422  # same name, same level
    assert client.post(f"/api/trips/{trip}/folders", json={"name": "x", "parent_id": str(uuid.uuid4())}).status_code == 422


def test_upload_into_a_folder_and_filter(client):
    trip = _trip(client)
    folder = client.post(f"/api/trips/{trip}/folders", json={"name": "Day 1"}).json()["id"]
    r = client.post(f"/api/trips/{trip}/photos", data={"folder_id": folder}, files=_png())
    assert r.status_code == 200 and r.json()["results"][0]["photo"]["folder_id"] == folder
    assert client.get(f"/api/trips/{trip}/photos?folder_id={folder}").json()["total"] == 1
    assert client.get(f"/api/trips/{trip}/photos?folder_id=root").json()["total"] == 0
    assert client.get(f"/api/trips/{trip}/photos").json()["total"] == 1
    assert client.get(f"/api/trips/{trip}/folders").json()["folders"][0]["photo_count"] == 1
    bad = client.post(f"/api/trips/{trip}/photos", data={"folder_id": str(uuid.uuid4())}, files=_png("b.png"))
    assert bad.status_code == 404


def test_deleting_a_folder_removes_subfolders_and_photos(client):
    trip = _trip(client)
    parent = client.post(f"/api/trips/{trip}/folders", json={"name": "P"}).json()["id"]
    child = client.post(f"/api/trips/{trip}/folders", json={"name": "C", "parent_id": parent}).json()["id"]
    client.post(f"/api/trips/{trip}/photos", data={"folder_id": child}, files=_png())
    assert client.delete(f"/api/folders/{parent}").status_code == 204
    assert client.get(f"/api/trips/{trip}/folders").json()["folders"] == []
    assert client.get(f"/api/trips/{trip}/photos").json()["total"] == 0


def test_banners_for_event_and_folder(client):
    trip = _trip(client)
    folder = client.post(f"/api/trips/{trip}/folders", json={"name": "F"}).json()["id"]
    assert client.get(f"/api/trips/{trip}/banner").status_code == 404
    assert client.put(f"/api/trips/{trip}/banner", files={"file": ("b.png", make_image("PNG"), "image/png")}).status_code == 204
    assert client.get(f"/api/trips/{trip}/banner").headers["content-type"] == "image/png"
    assert client.get(f"/api/trips/{trip}").json()["has_banner"] is True
    assert client.put(f"/api/folders/{folder}/banner", files={"file": ("b.png", make_image("PNG"), "image/png")}).status_code == 204
    assert client.get(f"/api/folders/{folder}/banner").status_code == 200
    assert client.put(f"/api/folders/{folder}/banner", files={"file": ("x.png", b"not an image", "image/png")}).status_code == 422
    assert client.get(f"/api/trips/{trip}/folders").json()["folders"][0]["has_banner"] is True


def test_outsiders_cannot_touch_folders(client, db_session):
    trip = _trip(client)
    folder = client.post(f"/api/trips/{trip}/folders", json={"name": "F"}).json()["id"]
    eve = make_client(db_session)
    register(eve, email="eve@example.com", name="Eve")
    assert eve.get(f"/api/trips/{trip}/folders").status_code == 404
    assert eve.post(f"/api/trips/{trip}/folders", json={"name": "x"}).status_code == 404
    assert eve.put(f"/api/folders/{folder}", json={"name": "x"}).status_code == 404
    assert eve.delete(f"/api/folders/{folder}").status_code == 404
    assert eve.get(f"/api/folders/{folder}/banner").status_code == 404


def test_member_can_list_but_not_manage(client, db_session):
    from tests.test_membership import bob, invite

    trip = _trip(client)
    folder = client.post(f"/api/trips/{trip}/folders", json={"name": "F"}).json()["id"]
    b = bob(db_session)
    b.post(f"/api/invitations/{invite(client, trip)['token']}/accept")
    assert b.get(f"/api/trips/{trip}/folders").status_code == 200
    assert b.post(f"/api/trips/{trip}/folders", json={"name": "x"}).status_code == 403
    assert b.delete(f"/api/folders/{folder}").status_code == 403
