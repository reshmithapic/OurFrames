from functools import lru_cache
from pathlib import Path

from app.ai.face_engine import FaceEngine
from app.core.config import get_settings


@lru_cache
def get_face_engine() -> FaceEngine:
    """The one engine instance (models load lazily on first use and are then reused)."""
    s = get_settings()
    if s.face_engine == "insightface":
        from app.ai.insightface_engine import InsightFaceEngine

        return InsightFaceEngine(Path(s.face_model_dir) / "insightface", s.face_model_name)
    if s.face_engine == "opencv":
        from app.ai.opencv_engine import OpenCvFaceEngine

        return OpenCvFaceEngine(Path(s.face_model_dir) / "opencv")
    raise ValueError(f"Unknown FACE_ENGINE {s.face_engine!r}")
