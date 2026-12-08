"""Dependencies for background processing. Tests override these with a fake engine / test database."""
from app.ai.face_engine import FaceEngine
from app.ai.factory import get_face_engine as _factory
from app.database.session import SessionLocal
from app.services.face_processing import SessionFactory


def get_session_factory() -> SessionFactory:
    return SessionLocal


def get_face_engine() -> FaceEngine:
    return _factory()
