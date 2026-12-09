import os

# Tests never touch the real database or secrets; these values only let Settings load.
os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://test:test@localhost:5432/test")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-long-enough-for-hs256-signing")
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["REQUIRE_SCAN_FOR_ALBUM"] = "false"  # most tests exercise other things; test_album_lock turns it on
os.environ["RECOVER_ON_STARTUP"] = "false"  # tests must never touch the real database

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, event  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app import models  # noqa: E402,F401
from app.database.base import Base  # noqa: E402
from app.ai.face_engine import BoundingBox, DetectedFace, FaceEngineError  # noqa: E402
from app.api.ai_deps import get_face_engine, get_session_factory  # noqa: E402
from app.database.session import get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )


    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _):  # SQLite ignores ON DELETE CASCADE unless this is set (PostgreSQL always enforces it)
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


class FakeFaceEngine:
    """Deterministic stand-in for InsightFace: no model files needed.

    `plan` maps a function of the image bytes to a result; by default every image has no faces.
    Set `faces` to a list of DetectedFace, or `error` to raise a FaceEngineError / any exception."""

    model_version = "fake:test"

    def __init__(self):
        self.faces: list[DetectedFace] = []
        self.error: Exception | None = None
        self.fail_on: set[bytes] = set()
        self.calls = 0
        self.plan: dict[bytes, list[DetectedFace]] = {}  # per-image result, overrides `faces`

    def detect_and_embed(self, image_bytes: bytes):
        self.calls += 1
        if self.error is not None or image_bytes in self.fail_on:
            raise self.error or FaceEngineError("boom")
        return list(self.plan.get(image_bytes, self.faces))


def fake_face(x=0.1, score=0.9, emb=(0.6, 0.8)) -> DetectedFace:
    return DetectedFace(BoundingBox(x, 0.1, x + 0.2, 0.4), score, list(emb))


@pytest.fixture()
def fake_engine():
    return FakeFaceEngine()


@pytest.fixture()
def client(db_session, fake_engine):
    def _get_db():
        yield db_session

    # Background tasks get their own sessions on the same in-memory database (StaticPool).
    factory = sessionmaker(bind=db_session.get_bind(), autoflush=False, expire_on_commit=False)
    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_session_factory] = lambda: factory
    app.dependency_overrides[get_face_engine] = lambda: fake_engine
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def make_client(db_session) -> TestClient:
    """A second, independent browser session (own cookie jar) on the same database."""
    return TestClient(app)


def register(c: TestClient, email="a@example.com", name="Alice", password="correct-horse-1"):
    """Creates an account (organizers need one), then gives it a verified phone so it can also join trips."""
    r = c.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert r.status_code == 201, r.text
    assert c.put("/api/auth/me", json={"phone": "9876543210"}).status_code == 200
    assert c.post("/api/auth/otp/verify", json={"code": "123456"}).status_code == 200
    return r


def see(db, trip_id, photo_ids):
    """Test shortcut: let the trip organizer see these photos (as if matched to their face scan)."""
    import uuid as _uuid

    from sqlalchemy import select as _select

    from app.models.photo_match import PhotoMatch
    from app.models.trip_member import TripMember

    member = db.scalars(_select(TripMember).where(TripMember.trip_id == _uuid.UUID(str(trip_id)), TripMember.role == "organizer")).one()
    for pid in photo_ids:
        db.add(PhotoMatch(photo_id=_uuid.UUID(str(pid)), member_id=member.id, score=1.0, status="confirmed"))
    db.commit()
