"""InsightFace implementation of FaceEngine.

Licensing: the InsightFace *code* is MIT, but its pretrained models (including buffalo_l) are
published for NON-COMMERCIAL RESEARCH use only. This project is a private portfolio proof of
concept. See docs/ai-model.md. The engine NEVER downloads weights: they must be placed on disk
manually, and a missing model raises ModelNotInstalled.
"""
import io
import threading
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from app.ai.face_engine import BoundingBox, DetectedFace, ImageUnreadable, ModelNotInstalled

_MAX_SIDE = 4000  # bounds memory on very large photos; the detector resizes internally anyway


class InsightFaceEngine:
    def __init__(self, model_dir: Path, model_name: str = "buffalo_l", det_size: tuple[int, int] = (640, 640)):
        self._model_dir = Path(model_dir)
        self._model_name = model_name
        self._det_size = det_size
        self._app = None
        self._lock = threading.Lock()

    @property
    def model_version(self) -> str:
        return f"insightface:{self._model_name}"

    @property
    def _pack_dir(self) -> Path:
        return self._model_dir / self._model_name

    def _load(self):
        if self._app is not None:
            return self._app
        with self._lock:
            if self._app is not None:
                return self._app
            if not self._pack_dir.is_dir() or not list(self._pack_dir.glob("*.onnx")):
                raise ModelNotInstalled(
                    "The face model is not installed. See docs/ai-model.md for how to install it."
                )
            from insightface.app import FaceAnalysis  # lazy: heavy import, only when needed

            # Passing an existing directory as `name` makes insightface skip its downloader.
            app = FaceAnalysis(name=str(self._pack_dir), providers=["CPUExecutionProvider"])
            app.prepare(ctx_id=-1, det_size=self._det_size)
            self._app = app
            return app

    @staticmethod
    def _decode(image_bytes: bytes) -> np.ndarray:
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                img = ImageOps.exif_transpose(img)  # phone photos: honour the orientation flag
                img = img.convert("RGB")
                if max(img.size) > _MAX_SIDE:
                    img.thumbnail((_MAX_SIDE, _MAX_SIDE))
                rgb = np.asarray(img)
        except Exception as exc:  # noqa: BLE001 - any decode problem is "unreadable"
            raise ImageUnreadable("The image could not be read for face analysis") from exc
        return np.ascontiguousarray(rgb[:, :, ::-1])  # InsightFace expects BGR

    def detect_and_embed(self, image_bytes: bytes) -> list[DetectedFace]:
        app = self._load()
        bgr = self._decode(image_bytes)
        height, width = bgr.shape[:2]
        faces = app.get(bgr)
        out: list[DetectedFace] = []
        for f in sorted(faces, key=lambda f: float(f.bbox[0])):  # stable left-to-right order
            if f.normed_embedding is None:
                continue
            x1, y1, x2, y2 = (float(v) for v in f.bbox)
            clamp = lambda v: min(max(v, 0.0), 1.0)  # noqa: E731
            out.append(
                DetectedFace(
                    bbox=BoundingBox(clamp(x1 / width), clamp(y1 / height), clamp(x2 / width), clamp(y2 / height)),
                    det_score=float(f.det_score),
                    embedding=[float(v) for v in f.normed_embedding],
                )
            )
        return out
