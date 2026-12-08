import io
import zipfile

from sqlalchemy import select

from app.models.audit_log import AuditLog
from app.services import zip_service
from tests.conftest import make_client, register, see
from tests.test_favourites import fav
from tests.test_matching import IMG, join, register_selfie, setup_plan, trip, upload_all  # noqa: F401
from tests.test_photos import make_image, upload


def names(resp):
    with zipfile.ZipFile(io.BytesIO(resp.content)) as z:
        assert z.testzip() is None
        return {i.filename: z.read(i) for i in z.infolist()}


def setup(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    bob = join(client, trip, db_session)
    register_selfie(bob, trip, fake_engine)
    return ids, bob


def test_member_zip_has_only_confirmed_photos_with_original_bytes(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    r = bob.get(f"/api/trips/{trip}/me/photos/download")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/zip"
    assert 'attachment; filename="Goa-my-photos.zip"' == r.headers["content-disposition"]
    assert r.headers["x-content-type-options"] == "nosniff" and "no-store" in r.headers["cache-control"]
    files = names(r)
    assert list(files) == ["same.png"]  # 'maybe' is only uncertain, 'other' is not Bob's
    assert files["same.png"] == IMG["same"]  # original bytes, untouched


def test_uncertain_becomes_included_once_confirmed_and_rejected_is_excluded(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    bob.put(f"/api/trips/{trip}/me/photos/{ids['maybe']}/decision", json={"decision": "confirm"})
    assert set(names(bob.get(f"/api/trips/{trip}/me/photos/download"))) == {"same.png", "maybe.png"}
    bob.put(f"/api/trips/{trip}/me/photos/{ids['same']}/decision", json={"decision": "reject"})
    assert set(names(bob.get(f"/api/trips/{trip}/me/photos/download"))) == {"maybe.png"}


def test_favourites_scope(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    assert bob.get(f"/api/trips/{trip}/me/photos/download?scope=favourites").status_code == 404  # none yet
    fav(bob, ids["same"])
    assert set(names(bob.get(f"/api/trips/{trip}/me/photos/download?scope=favourites"))) == {"same.png"}
    assert bob.get(f"/api/trips/{trip}/me/photos/download?scope=bogus").status_code == 422


def test_organizer_downloads_whole_album_members_cannot(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    assert set(names(client.get(f"/api/trips/{trip}/photos/download"))) == {"same.png", "maybe.png", "other.png"}
    fav(client, ids["other"])
    assert set(names(client.get(f"/api/trips/{trip}/photos/download?scope=favourites"))) == {"other.png"}
    assert bob.get(f"/api/trips/{trip}/photos/download").status_code == 403


def test_outsiders_and_anonymous_get_nothing(client, trip, fake_engine, db_session):
    setup(client, trip, fake_engine, db_session)
    eve = make_client(db_session)
    assert make_client(db_session).get(f"/api/trips/{trip}/photos/download").status_code == 401
    register(eve, email="eve@example.com", name="Eve")
    for url in (f"/api/trips/{trip}/photos/download", f"/api/trips/{trip}/me/photos/download"):
        assert eve.get(url).status_code == 404


def test_nothing_to_download_is_a_clear_404(client, trip, fake_engine, db_session):
    assert client.get(f"/api/trips/{trip}/photos/download").status_code == 404  # empty album
    assert client.get(f"/api/trips/{trip}/me/photos/download").json()["detail"] == "There are no photos to download"


def test_withdrawing_consent_removes_access_to_the_zip(client, trip, fake_engine, db_session):
    ids, bob = setup(client, trip, fake_engine, db_session)
    bob.delete(f"/api/trips/{trip}/me/consent")
    assert bob.get(f"/api/trips/{trip}/me/photos/download").status_code == 404


def test_duplicate_file_names_are_made_unique(client, trip, fake_engine, db_session):
    ids = []
    for color in ((1, 1, 1), (2, 2, 2), (3, 3, 3)):
        ids.append(upload(client, trip, [("IMG_001.png", make_image(color=color), "image/png")]).json()["results"][0]["photo"]["id"])
    see(db_session, trip, ids)
    assert sorted(names(client.get(f"/api/trips/{trip}/me/photos/download"))) == ["IMG_001 (2).png", "IMG_001 (3).png", "IMG_001.png"]


def test_unique_names_are_case_insensitive_and_unsafe_names_are_neutralised():
    class P:
        def __init__(self, name, i):
            import datetime, uuid
            self.file_name, self.id, self.created_at = name, uuid.uuid4(), datetime.datetime(2026, 1, 1)
    got = [e.name for e in zip_service._entries([P("A.jpg", 1), P("a.JPG", 2), P("../../etc/passwd", 3), P("noext", 4), P("noext", 5)])]
    assert got == ["A.jpg", "a (2).JPG", "passwd", "noext", "noext (2)"]


def test_archive_filename_is_safe_ascii():
    assert zip_service.archive_filename('Goa "2026"; ../x\r\nSet-Cookie: a', "album") == "Goa_2026_x_Set_Cookie_a-album.zip"
    assert zip_service.archive_filename("日本旅行", "album") == "trip-album.zip"


def test_trip_title_with_quotes_cannot_break_the_header(client, fake_engine, db_session):
    register(client)
    t = client.post("/api/trips", json={"title": 'Evil"; filename="x.exe'}).json()["id"]
    pid = upload(client, t, [("a.png", make_image(), "image/png")]).json()["results"][0]["photo"]["id"]
    see(db_session, t, [pid])
    r = client.get(f"/api/trips/{t}/me/photos/download")
    assert r.headers["content-disposition"] == 'attachment; filename="Evil_filename_x_exe-my-photos.zip"'


def _organizer_entries(db_session, factory, trip, ids):
    import uuid

    from sqlalchemy import select as sel

    from app.models.trip_member import TripMember

    see(db_session, trip, ids)
    with factory() as s:
        member = s.scalars(sel(TripMember).where(TripMember.trip_id == uuid.UUID(trip), TripMember.role == "organizer")).one()
        return zip_service.my_entries(s, uuid.UUID(trip), member.id, False)


def test_a_photo_deleted_during_the_download_is_skipped(client, trip, fake_engine, db_session):
    from sqlalchemy.orm import sessionmaker

    setup_plan(fake_engine)
    ids = upload_all(client, trip)
    factory = sessionmaker(bind=db_session.get_bind(), expire_on_commit=False)
    entries = _organizer_entries(db_session, factory, trip, list(ids.values()))
    client.delete(f"/api/photos/{ids['same']}")  # gone before the generator reads it
    data = b"".join(zip_service.stream_zip(factory, entries))
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        assert z.testzip() is None and sorted(z.namelist()) == ["maybe.png", "other.png"]


def test_download_is_audited_without_file_names(client, trip, fake_engine, db_session):
    setup_plan(fake_engine)
    see(db_session, trip, list(upload_all(client, trip).values()))
    client.get(f"/api/trips/{trip}/me/photos/download")
    row = db_session.scalars(select(AuditLog).where(AuditLog.action == "photos.zip_downloaded")).one()
    assert row.detail == {"count": 3, "scope": "mine:all"}


def test_zip_is_streamed_in_chunks_not_built_in_memory(client, trip, fake_engine, db_session):
    from sqlalchemy.orm import sessionmaker

    ids = [
        upload(client, trip, [(f"p{i}.png", make_image(size=(200 + i, 200), color=(i, 9, 9)), "image/png")]).json()["results"][0]["photo"]["id"]
        for i in range(4)
    ]
    factory = sessionmaker(bind=db_session.get_bind(), expire_on_commit=False)
    entries = _organizer_entries(db_session, factory, trip, ids)
    chunks = list(zip_service.stream_zip(factory, entries))
    assert len([c for c in chunks if c]) >= 4  # one chunk per photo plus the directory
