import uuid

import pytest
from sqlalchemy import func, select

from app.ai.face_engine import FaceEngineError, ModelNotInstalled
from app.ai.insightface_engine import InsightFaceEngine
from app.models.face_embedding import FaceEmbedding
from app.models.photo import Photo
from tests.conftest import fake_face, register
from tests.test_photos import make_image, upload


@pytest.fixture()
def trip(client):
    register(client)
    return client.post("/api/trips", json={"title": "Goa"}).json()["id"]


def one(client, trip, color=(1, 2, 3)):
    r = upload(client, trip, [("a.png", make_image(color=color), "image/png")])
    return r.json()["results"][0]["photo"]["id"]


def photo_row(db, photo_id):
    return db.scalars(select(Photo).where(Photo.id == uuid.UUID(str(photo_id)))).one()


def test_faces_are_stored_and_status_is_done(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face(0.1), fake_face(0.6, emb=(1.0, 0.0))]
    pid = one(client, trip)
    db_session.expire_all()
    p = photo_row(db_session, pid)
    assert (p.processing_status, p.faces_detected, p.processing_error) == ("done", 2, None)
    assert p.processed_at is not None
    rows = db_session.scalars(select(FaceEmbedding).order_by(FaceEmbedding.face_index)).all()
    assert [r.face_index for r in rows] == [0, 1]
    assert rows[1].embedding == [1.0, 0.0] and rows[0].model_version == "fake:test"
    assert set(rows[0].bbox) == {"x1", "y1", "x2", "y2"}


def test_zero_faces_is_done_not_failed(client, trip, db_session):
    pid = one(client, trip)
    db_session.expire_all()
    p = photo_row(db_session, pid)
    assert (p.processing_status, p.faces_detected) == ("done", 0)


def test_engine_failure_marks_failed_with_safe_message(client, trip, fake_engine, db_session):
    fake_engine.error = ModelNotInstalled("The face model is not installed.")
    pid = one(client, trip)
    listing = client.get(f"/api/trips/{trip}/photos").json()
    item = listing["items"][0]
    assert item["id"] == pid and item["processing_status"] == "failed"
    assert "not installed" in item["processing_error"]
    assert listing["status_counts"] == {"failed": 1}


def test_unexpected_error_is_generic_and_leaks_nothing(client, trip, fake_engine):
    fake_engine.error = RuntimeError("secret path C:\\models\\x.onnx")
    one(client, trip)
    item = client.get(f"/api/trips/{trip}/photos").json()["items"][0]
    assert item["processing_status"] == "failed"
    assert "secret" not in item["processing_error"] and "onnx" not in item["processing_error"]


def test_one_bad_photo_does_not_stop_the_batch(client, trip, fake_engine, db_session):
    bad = make_image(color=(9, 9, 9))
    fake_engine.fail_on = {bad}
    fake_engine.faces = [fake_face()]
    r = upload(client, trip, [("ok1.png", make_image(color=(1, 1, 1)), "image/png"),
                              ("bad.png", bad, "image/png"),
                              ("ok2.png", make_image(color=(2, 2, 2)), "image/png")])
    assert r.json()["uploaded"] == 3
    counts = client.get(f"/api/trips/{trip}/photos").json()["status_counts"]
    assert counts == {"done": 2, "failed": 1}


def test_reprocess_retries_failed_only(client, trip, fake_engine, db_session):
    fake_engine.error = FaceEngineError("temporary")
    one(client, trip, (1, 1, 1))
    fake_engine.error = None
    fake_engine.faces = [fake_face()]
    one(client, trip, (2, 2, 2))  # done
    calls_before = fake_engine.calls
    r = client.post(f"/api/trips/{trip}/photos/process")
    assert r.status_code == 202 and r.json() == {"queued": 1}
    assert fake_engine.calls == calls_before + 1  # only the failed one was retried
    assert client.get(f"/api/trips/{trip}/photos").json()["status_counts"] == {"done": 2}
    assert db_session.scalar(select(func.count(FaceEmbedding.id))) == 2


def test_reprocess_replaces_old_embeddings_instead_of_duplicating(client, trip, fake_engine, db_session):
    from app.services import face_processing
    from sqlalchemy.orm import sessionmaker

    fake_engine.faces = [fake_face()]
    pid = one(client, trip)
    db_session.execute(Photo.__table__.update().values(processing_status="failed"))
    db_session.commit()
    factory = sessionmaker(bind=db_session.get_bind())
    import uuid
    face_processing.process_photo(uuid.UUID(pid), factory, fake_engine)
    assert db_session.scalar(select(func.count(FaceEmbedding.id))) == 1


def test_reprocess_is_organizer_only_and_hidden_from_outsiders(client, trip):
    from tests.conftest import make_client

    outsider = make_client(None)
    register(outsider, email="b@example.com", name="Bob")
    assert outsider.post(f"/api/trips/{trip}/photos/process").status_code == 404


def test_embeddings_never_appear_in_api_responses(client, trip, fake_engine):
    fake_engine.faces = [fake_face(emb=(0.123456, 0.654321))]
    pid = one(client, trip)
    for url in (f"/api/trips/{trip}/photos", f"/api/trips/{trip}"):
        text = client.get(url).text
        assert "embedding" not in text and "0.123456" not in text
    assert pid


def test_deleting_a_photo_deletes_its_embeddings(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face()]
    pid = one(client, trip)
    assert db_session.scalar(select(func.count(FaceEmbedding.id))) == 1
    assert client.delete(f"/api/photos/{pid}").status_code == 204
    assert db_session.scalar(select(func.count(FaceEmbedding.id))) == 0


def test_deleting_a_trip_deletes_its_embeddings(client, trip, fake_engine, db_session):
    fake_engine.faces = [fake_face()]
    one(client, trip)
    assert client.delete(f"/api/trips/{trip}").status_code == 204
    assert db_session.scalar(select(func.count(FaceEmbedding.id))) == 0


def test_insightface_engine_refuses_to_download_when_model_is_missing(tmp_path):
    engine = InsightFaceEngine(tmp_path / "nothing-here")
    with pytest.raises(ModelNotInstalled):
        engine.detect_and_embed(make_image())
    assert not (tmp_path / "nothing-here").exists()  # nothing was created or downloaded


def test_photos_stuck_in_processing_or_pending_after_a_restart_are_picked_up_again(client, trip, fake_engine, db_session):
    from sqlalchemy.orm import sessionmaker

    from app.services import face_processing

    pid = one(client, trip)
    db_session.execute(Photo.__table__.update().values(processing_status="processing"))  # as if the server died mid-job
    db_session.commit()
    factory = sessionmaker(bind=db_session.get_bind())
    assert face_processing.recover_interrupted(factory) == 1
    assert face_processing.recover_interrupted(factory) == 0
    assert client.get(f"/api/trips/{trip}/photos").json()["status_counts"] == {"pending": 1}
    assert face_processing.resume_pending(factory, fake_engine) == 1
    item = client.get(f"/api/trips/{trip}/photos").json()["items"][0]
    assert (item["id"], item["processing_status"]) == (pid, "done")
    assert face_processing.resume_pending(factory, fake_engine) == 0  # nothing left


def test_resume_does_not_retry_failed_photos(client, trip, fake_engine, db_session):
    from sqlalchemy.orm import sessionmaker

    from app.services import face_processing

    fake_engine.error = FaceEngineError("broken image")
    one(client, trip)
    calls = fake_engine.calls
    assert face_processing.resume_pending(sessionmaker(bind=db_session.get_bind()), fake_engine) == 0
    assert fake_engine.calls == calls
