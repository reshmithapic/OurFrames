"""The replaceable face-recognition interface.

Everything outside `app/ai/` depends only on this module, never on a specific library, so the
engine (InsightFace today) can be swapped for another one without touching services or routes.
"""
from dataclasses import dataclass, field
from typing import Protocol


class FaceEngineError(Exception):
    """Base class. `str(exc)` is safe to show to users (no paths, no internals)."""


class ModelNotInstalled(FaceEngineError):
    """The model files are not on disk. The engine never downloads anything by itself."""


class ImageUnreadable(FaceEngineError):
    """The image could not be decoded for analysis."""


@dataclass(frozen=True)
class BoundingBox:
    """Face rectangle as fractions of the image size (0..1), so it is resolution-independent."""

    x1: float
    y1: float
    x2: float
    y2: float


@dataclass(frozen=True)
class DetectedFace:
    bbox: BoundingBox
    det_score: float
    # L2-normalised, so cosine similarity is a plain dot product. Never logged or sent to clients.
    embedding: list[float] = field(repr=False)


class FaceEngine(Protocol):
    @property
    def model_version(self) -> str:
        """Identifies the model that produced the embeddings; embeddings of different versions must not be compared."""

    def detect_and_embed(self, image_bytes: bytes) -> list[DetectedFace]:
        """All faces found in the image (possibly none). Raises FaceEngineError on failure."""
