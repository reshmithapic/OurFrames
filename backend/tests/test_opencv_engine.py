"""Runs the real YuNet + SFace models on a real face photo. Skipped if the models are not downloaded."""
import io
from pathlib import Path

import numpy as np
import pytest
from PIL import Image
from sqlalchemy import select

from app.ai.opencv_engine import DETECTOR_FILE, RECOGNIZER_FILE, OpenCvFaceEngine
from app.api.ai_deps import get_face_engine
from app.main import app
from app.models.face_embedding import FaceEmbedding
from tests.conftest import register
from tests.test_photos import upload

MODELS = Path(__file__).resolve().parent.parent / "models" / "opencv"
pytestmark = pytest.mark.skipif(
    not ((MODELS / DETECTOR_FILE).is_file() and (MODELS / RECOGNIZER_FILE).is_file()),
    reason="run scripts/download_opencv_models.py first",
)


def png(arr) -> bytes:
    out = io.BytesIO()
    Image.fromarray(arr).save(out, "PNG")
    return out.getvalue()


@pytest.fixture(scope="module")
def engine():
    return OpenCvFaceEngine(MODELS)


@pytest.fixture(scope="module")
def portrait():
    from skimage import data

    return data.astronaut()  # public-domain NASA portrait of one person


def test_detects_one_face_with_a_normalised_embedding(engine, portrait):
    faces = engine.detect_and_embed(png(portrait))
    assert len(faces) == 1
    f = faces[0]
    assert len(f.embedding) == 128 and abs(np.linalg.norm(f.embedding) - 1) < 1e-4
    assert 0 <= f.bbox.x1 < f.bbox.x2 <= 1 and 0 <= f.bbox.y1 < f.bbox.y2 <= 1
    assert f.det_score > 0.8


def test_same_person_in_a_different_photo_is_very_similar(engine, portrait):
    a = engine.detect_and_embed(png(portrait))[0]
    crop = Image.fromarray(portrait).crop((0, 0, 400, 400)).resize((600, 600))
    b = engine.detect_and_embed(png(np.asarray(crop)))[0]
    assert float(np.dot(a.embedding, b.embedding)) > 0.8


def test_images_without_faces_return_nothing(engine):
    assert engine.detect_and_embed(png(np.full((300, 300, 3), 128, np.uint8))) == []
    assert engine.detect_and_embed(png(np.random.default_rng(1).integers(0, 255, (300, 300, 3), dtype=np.uint8))) == []


def test_full_pipeline_upload_stores_real_embedding(client, db_session, engine, portrait):
    app.dependency_overrides[get_face_engine] = lambda: engine
    register(client)
    trip = client.post("/api/trips", json={"title": "Real"}).json()["id"]
    upload(client, trip, [("face.png", png(portrait), "image/png")])
    item = client.get(f"/api/trips/{trip}/photos").json()["items"][0]
    assert (item["processing_status"], item["faces_detected"]) == ("done", 1)
    row = db_session.scalars(select(FaceEmbedding)).one()
    assert len(row.embedding) == 128 and row.model_version.startswith("opencv:")


def test_real_selfie_registration_matches_the_same_face_in_a_trip_photo(client, db_session, engine, portrait):
    """Phase 5 + 4 together with the real models: a selfie template is close to the template of the same face in a photo."""
    from app.models.member_face import MemberFace

    app.dependency_overrides[get_face_engine] = lambda: engine
    register(client)
    trip = client.post("/api/trips", json={"title": "Real"}).json()["id"]
    client.post(f"/api/trips/{trip}/me/consent", json={"version": "1.0"})
    selfie = Image.fromarray(portrait).crop((50, 0, 450, 400)).resize((600, 600))  # a differently framed shot
    out = io.BytesIO()
    selfie.save(out, "JPEG")
    r = client.post(f"/api/trips/{trip}/me/selfies", files={"file": ("me.jpg", out.getvalue(), "image/jpeg")})
    assert r.status_code == 201, r.text
    upload(client, trip, [("group.png", png(portrait), "image/png")])
    mine = db_session.scalars(select(MemberFace)).one().embedding
    theirs = db_session.scalars(select(FaceEmbedding)).one().embedding
    assert float(np.dot(mine, theirs)) > 0.8


def test_real_models_produce_a_confirmed_match_and_ignore_a_face_free_photo(client, db_session, engine, portrait):
    app.dependency_overrides[get_face_engine] = lambda: engine
    register(client)
    trip = client.post("/api/trips", json={"title": "Real"}).json()["id"]
    up = upload(client, trip, [("group.png", png(portrait), "image/png"), ("empty.png", png(np.full((300, 300, 3), 90, np.uint8)), "image/png")])
    group_id = up.json()["results"][0]["photo"]["id"]
    client.post(f"/api/trips/{trip}/me/consent", json={"version": "1.0"})
    out = io.BytesIO()
    Image.fromarray(portrait).crop((50, 0, 450, 400)).resize((600, 600)).save(out, "JPEG")
    assert client.post(f"/api/trips/{trip}/me/selfies", files={"file": ("me.jpg", out.getvalue(), "image/jpeg")}).status_code == 201
    mine = client.get(f"/api/trips/{trip}/me/photos").json()
    assert [i["photo"]["id"] for i in mine["items"]] == [group_id]
