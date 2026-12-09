import io
import uuid

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import func, select

from app.core.config import get_settings
from app.main import app
from app.models.photo import Photo, PhotoOriginal, PhotoThumbnail
from app.models.trip_member import TripMember
from app.models.user import User
from tests.conftest import register, see


def make_image(fmt="PNG", size=(120, 80), color=(200, 30, 30), mode="RGB") -> bytes:
    out = io.BytesIO()
    Image.new(mode, size, color if mode == "RGB" else (*color, 128)).save(out, format=fmt)
    return out.getvalue()


def upload(client, trip_id, files):
    """files: list of (name, bytes, content_type)"""
    return client.post(
        f"/api/trips/{trip_id}/photos",
        files=[("files", (name, data, ctype)) for name, data, ctype in files],
    )


@pytest.fixture()
def trip(client):
    register(client)
    return client.post("/api/trips", json={"title": "Goa"}).json()["id"]


def test_upload_multiple_formats_and_serve_originals_and_thumbnails(client, trip, db_session):
    jpg, png, webp = make_image("JPEG"), make_image("PNG"), make_image("WEBP")
    r = upload(client, trip, [("a.jpg", jpg, "image/jpeg"), ("b.png", png, "image/png"), ("c.webp", webp, "image/webp")])
    assert r.status_code == 200
    body = r.json()
    assert (body["uploaded"], body["duplicates"], body["rejected"]) == (3, 0, 0)

    items = {x["file_name"]: x["photo"] for x in body["results"]}
    assert items["a.jpg"]["content_type"] == "image/jpeg"
    assert items["b.png"]["content_type"] == "image/png"
    assert items["c.webp"]["content_type"] == "image/webp"
    assert items["a.jpg"]["processing_status"] in ("pending", "done")  # upload response is built before processing

    see(db_session, trip, [items["b.png"]["id"]])  # images are only served to someone the photo is matched to
    original = client.get(items["b.png"]["image_url"])
    assert original.status_code == 200 and original.content == png  # original quality, byte for byte
    assert original.headers["content-type"] == "image/png"
    assert "private" in original.headers["cache-control"]
    assert original.headers["x-content-type-options"] == "nosniff"

    thumb = client.get(items["b.png"]["thumbnail_url"])
    assert thumb.status_code == 200 and thumb.headers["content-type"] == "image/jpeg"
    assert Image.open(io.BytesIO(thumb.content)).format == "JPEG"


def test_thumbnail_is_bounded_and_keeps_aspect_ratio(client, trip, db_session):
    big = make_image("JPEG", size=(2000, 1000))
    photo = upload(client, trip, [("big.jpg", big, "image/jpeg")]).json()["results"][0]["photo"]
    assert (photo["width"], photo["height"]) == (2000, 1000)
    see(db_session, trip, [photo["id"]])
    thumb = Image.open(io.BytesIO(client.get(photo["thumbnail_url"]).content))
    assert max(thumb.size) <= get_settings().thumbnail_size and thumb.size[0] == 2 * thumb.size[1]


def test_transparent_png_thumbnail_works(client, trip):
    rgba = make_image("PNG", mode="RGBA")
    r = upload(client, trip, [("t.png", rgba, "image/png")])
    assert r.json()["uploaded"] == 1


def test_duplicate_is_detected_even_with_different_name(client, trip, db_session):
    data = make_image("PNG")
    assert upload(client, trip, [("one.png", data, "image/png")]).json()["uploaded"] == 1
    again = upload(client, trip, [("renamed.png", data, "image/png")]).json()
    assert (again["uploaded"], again["duplicates"]) == (0, 1)
    assert db_session.scalar(select(func.count()).select_from(Photo)) == 1


def test_duplicate_within_same_request(client, trip):
    data = make_image("JPEG")
    r = upload(client, trip, [("a.jpg", data, "image/jpeg"), ("b.jpg", data, "image/jpeg")]).json()
    assert (r["uploaded"], r["duplicates"]) == (1, 1)


def test_same_photo_allowed_in_different_trips(client, trip):
    data = make_image("PNG")
    other_trip = client.post("/api/trips", json={"title": "Other"}).json()["id"]
    assert upload(client, trip, [("a.png", data, "image/png")]).json()["uploaded"] == 1
    assert upload(client, other_trip, [("a.png", data, "image/png")]).json()["uploaded"] == 1


@pytest.mark.parametrize(
    "name,data",
    [
        ("notes.jpg", b"this is plain text pretending to be a photo"),
        ("evil.png", b"<?php echo 'hi'; ?>"),
        ("empty.png", b""),
        ("gif.png", b"GIF89a" + b"\x00" * 50),
    ],
)
def test_non_images_are_rejected_without_failing_the_batch(client, trip, name, data):
    good = make_image("PNG")
    r = upload(client, trip, [(name, data, "image/png"), ("good.png", good, "image/png")]).json()
    assert (r["uploaded"], r["rejected"]) == (1, 1)
    assert r["results"][0]["status"] == "rejected" and r["results"][0]["error"]


def test_truncated_image_is_rejected(client, trip):
    data = make_image("PNG", size=(300, 300))
    r = upload(client, trip, [("cut.png", data[: len(data) // 2], "image/png")]).json()
    assert r["rejected"] == 1


def test_real_type_is_detected_from_bytes_not_from_name_or_header(client, trip):
    png = make_image("PNG")
    photo = upload(client, trip, [("holiday.jpg", png, "image/jpeg")]).json()["results"][0]["photo"]
    assert photo["content_type"] == "image/png"


def test_oversized_file_is_rejected(client, trip, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_upload_mb", 0)  # any non-empty file is too large
    r = upload(client, trip, [("a.png", make_image("PNG"), "image/png")]).json()
    assert r["rejected"] == 1 and "larger than" in r["results"][0]["error"]


def test_decompression_bomb_limit(client, trip, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_image_pixels", 1000)
    r = upload(client, trip, [("a.png", make_image("PNG", size=(120, 80)), "image/png")]).json()
    assert r["rejected"] == 1


def test_photo_quota_per_trip(client, trip, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_photos_per_trip", 2)
    files = [(f"{i}.png", make_image("PNG", color=(i * 40, 0, 0)), "image/png") for i in range(1, 4)]
    r = upload(client, trip, files).json()
    assert (r["uploaded"], r["rejected"]) == (2, 1) and "maximum" in r["results"][2]["error"]


def test_too_many_files_in_one_request(client, trip, monkeypatch):
    monkeypatch.setattr(get_settings(), "max_files_per_request", 2)
    files = [(f"{i}.png", make_image("PNG", color=(i, 0, 0)), "image/png") for i in range(3)]
    assert upload(client, trip, files).status_code == 413


def test_file_names_are_sanitized(client, trip):
    r = upload(client, trip, [("../../etc/passwd.png", make_image("PNG"), "image/png")]).json()
    assert r["results"][0]["file_name"] == "passwd.png"


def test_sanitize_filename_unit():
    from app.utils.images import sanitize_filename

    assert sanitize_filename("..\\..\\windows\\system32\\a.png") == "a.png"
    assert sanitize_filename("a\x00b\x1f.png") == "ab.png"  # control characters removed
    assert sanitize_filename("   ") == "photo" and sanitize_filename(None) == "photo"
    assert sanitize_filename("...") == "photo"
    long_name = sanitize_filename("x" * 500 + ".jpg")
    assert len(long_name) <= 200 and long_name.endswith(".jpg")


def test_list_is_paginated_and_never_contains_image_bytes(client, trip):
    files = [(f"{i}.png", make_image("PNG", color=(i * 20, 5, 5)), "image/png") for i in range(1, 6)]
    upload(client, trip, files)
    page = client.get(f"/api/trips/{trip}/photos?limit=2&offset=0")
    assert page.status_code == 200
    body = page.json()
    assert body["total"] == 5 and len(body["items"]) == 2 and body["status_counts"] == {"done": 5}
    assert "image_data" not in page.text and "thumb_data" not in page.text
    last = client.get(f"/api/trips/{trip}/photos?limit=2&offset=4").json()
    assert len(last["items"]) == 1
    assert client.get(f"/api/trips/{trip}/photos?limit=1000").status_code == 422


def test_etag_gives_304(client, trip, db_session):
    photo = upload(client, trip, [("a.png", make_image("PNG"), "image/png")]).json()["results"][0]["photo"]
    see(db_session, trip, [photo["id"]])
    first = client.get(photo["thumbnail_url"])
    again = client.get(photo["thumbnail_url"], headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304 and again.content == b""


def test_delete_photo_removes_bytes(client, trip, db_session):
    photo = upload(client, trip, [("a.png", make_image("PNG"), "image/png")]).json()["results"][0]["photo"]
    assert client.delete(f"/api/photos/{photo['id']}").status_code == 204
    assert client.get(photo["image_url"]).status_code == 404
    for model in (Photo, PhotoOriginal, PhotoThumbnail):
        assert db_session.scalar(select(func.count()).select_from(model)) == 0


def test_delete_trip_removes_all_photo_data_and_counts_are_real(client, trip, db_session):
    upload(client, trip, [("a.png", make_image("PNG"), "image/png"), ("b.png", make_image("PNG", color=(1, 2, 3)), "image/png")])
    assert client.get(f"/api/trips/{trip}").json()["photo_count"] == 2
    assert client.get("/api/dashboard").json()["total_photos"] == 2
    assert client.delete(f"/api/trips/{trip}").status_code == 204
    for model in (Photo, PhotoOriginal, PhotoThumbnail):
        assert db_session.scalar(select(func.count()).select_from(model)) == 0


# ---------- authorization ----------


def _other_user(email="b@example.com", name="Bob") -> TestClient:
    c = TestClient(app)
    register(c, email=email, name=name)
    return c


def test_non_member_guest_access_is_rejected(client, trip):
    anon = TestClient(app)
    assert anon.get(f"/api/trips/{trip}/photos").status_code == 404
    assert anon.post(f"/api/trips/{trip}/photos", files=[("files", ("a.png", make_image(), "image/png"))]).status_code == 404
    assert anon.get(f"/api/photos/{uuid.uuid4()}/image").status_code == 404


def test_outsider_cannot_list_upload_view_or_delete(client, trip):
    photo = upload(client, trip, [("a.png", make_image("PNG"), "image/png")]).json()["results"][0]["photo"]
    outsider = _other_user()
    assert outsider.get(f"/api/trips/{trip}/photos").status_code == 404
    assert upload(outsider, trip, [("x.png", make_image("PNG", color=(9, 9, 9)), "image/png")]).status_code == 404
    assert outsider.get(photo["image_url"]).status_code == 404
    assert outsider.get(photo["thumbnail_url"]).status_code == 404
    assert outsider.delete(f"/api/photos/{photo['id']}").status_code == 404


def test_member_cannot_upload_and_cannot_see_the_album_yet(client, trip, db_session):
    photo = upload(client, trip, [("a.png", make_image("PNG"), "image/png")]).json()["results"][0]["photo"]
    member = _other_user()
    bob = db_session.scalar(select(User).where(User.name == "Bob"))
    db_session.add(TripMember(trip_id=uuid.UUID(trip), user_id=bob.id, role="member"))
    db_session.commit()

    assert upload(member, trip, [("x.png", make_image("PNG", color=(9, 9, 9)), "image/png")]).status_code == 403
    assert member.get(f"/api/trips/{trip}/photos").status_code == 403
    # Members only get photos they appear in (Phase 6): until then, nothing, and no hint that photos exist.
    assert member.get(photo["image_url"]).status_code == 404
    assert member.delete(f"/api/photos/{photo['id']}").status_code == 404
    assert member.get(f"/api/trips/{trip}").json()["photo_count"] == 0


def test_phone_camera_jpegs_in_mpo_format_are_accepted(client, trip):
    """Many phone photos are JPEG files that Pillow reports as 'MPO'. They must upload like any JPG."""
    import io

    from PIL import Image

    out = io.BytesIO()
    Image.new("RGB", (120, 80), (10, 120, 200)).save(out, format="MPO")
    data = out.getvalue()
    assert data.startswith(b"\xff\xd8\xff")
    r = upload(client, trip, [("IMG_2778.JPG", data, "image/jpeg")])
    assert r.status_code == 200 and r.json()["uploaded"] == 1, r.json()
    assert r.json()["results"][0]["photo"]["content_type"] == "image/jpeg"
