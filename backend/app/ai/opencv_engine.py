"""OpenCV implementation of FaceEngine: YuNet (detection) + SFace (recognition embeddings).

Licensing (verified in the opencv/opencv_zoo repository): YuNet is MIT, SFace is Apache 2.0, both
permit commercial use. The engine never downloads anything; run scripts/download_opencv_models.py once.
"""
import io
import threading
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

from app.ai.face_engine import BoundingBox, DetectedFace, ImageUnreadable, ModelNotInstalled

DETECTOR_FILE = "face_detection_yunet_2023mar.onnx"
RECOGNIZER_FILE = "face_recognition_sface_2021dec.onnx"
_MAX_SIDE = 2000  # YuNet is built for modest sizes; larger photos are downscaled before detection


class OpenCvFaceEngine:
    def __init__(self, model_dir: Path, score_threshold: float = 0.8):
        self._dir = Path(model_dir)
        self._score_threshold = score_threshold
        self._detector = None
        self._recognizer = None
        self._lock = threading.Lock()  # OpenCV detector objects hold per-call state: one image at a time

    @property
    def model_version(self) -> str:
        return f"opencv:yunet-2023mar+sface-2021dec"

    def _load(self) -> None:
        if self._detector is not None:
            return
        det, rec = self._dir / DETECTOR_FILE, self._dir / RECOGNIZER_FILE
        if not det.is_file() or not rec.is_file():
            raise ModelNotInstalled("The face model is not installed. See docs/ai-model.md for how to install it.")
        self._detector = cv2.FaceDetectorYN.create(str(det), "", (320, 320), self._score_threshold, 0.3, 5000)
        self._recognizer = cv2.FaceRecognizerSF.create(str(rec), "")

    @staticmethod
    def _decode(image_bytes: bytes) -> np.ndarray:
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                img = ImageOps.exif_transpose(img).convert("RGB")
                if max(img.size) > _MAX_SIDE:
                    img.thumbnail((_MAX_SIDE, _MAX_SIDE))
                rgb = np.asarray(img)
        except Exception as exc:  # noqa: BLE001
            raise ImageUnreadable("The image could not be read for face analysis") from exc
        return np.ascontiguousarray(rgb[:, :, ::-1])  # BGR

    def detect_and_embed(self, image_bytes: bytes) -> list[DetectedFace]:
        with self._lock:
            self._load()
            bgr = self._decode(image_bytes)
            h, w = bgr.shape[:2]
            self._detector.setInputSize((w, h))
            _, rows = self._detector.detect(bgr)
            if rows is None:
                return []
            out: list[DetectedFace] = []
            for row in sorted(rows, key=lambda r: float(r[0])):  # left-to-right
                aligned = self._recognizer.alignCrop(bgr, row)
                vec = self._recognizer.feature(aligned).flatten().astype(np.float64)
                norm = float(np.linalg.norm(vec))
                if norm == 0:
                    continue
                x, y, bw, bh = (float(v) for v in row[:4])
                clamp = lambda v: min(max(v, 0.0), 1.0)  # noqa: E731
                out.append(
                    DetectedFace(
                        bbox=BoundingBox(clamp(x / w), clamp(y / h), clamp((x + bw) / w), clamp((y + bh) / h)),
                        det_score=float(row[-1]),
                        embedding=[float(v) for v in vec / norm],
                    )
                )
            return out
