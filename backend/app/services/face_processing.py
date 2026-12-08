"""Face detection pipeline for uploaded photos.

Designed to run outside the request (FastAPI BackgroundTasks today, a Celery worker later):
it takes ids and a session factory, never a request-scoped session or user, so only the
scheduling code has to change when a real job queue is introduced.
"""
import logging
import uuid
from collections.abc import Callable
from datetime import datetime, timezone

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.ai.face_engine import FaceEngine, FaceEngineError
from app.models.face_embedding import FaceEmbedding
from app.models.photo import Photo
from app.services import matching_service
from app.services.storage import get_storage

logger = logging.getLogger(__name__)

SessionFactory = Callable[[], Session]


def _claim(db: Session, photo_id: uuid.UUID) -> bool:
    """Atomically move pending/failed -> processing so two workers never handle the same photo."""
    result = db.execute(
        update(Photo)
        .where(Photo.id == photo_id, Photo.processing_status.in_(("pending", "failed")))
        .values(processing_status="processing", processing_error=None)
    )
    db.commit()
    return result.rowcount == 1


def process_photo(photo_id: uuid.UUID, session_factory: SessionFactory, engine: FaceEngine) -> None:
    """Detect faces in one photo and store their embeddings. Never raises: failures are recorded
    on the photo so one bad image cannot stop a batch."""
    with session_factory() as db:
        if not _claim(db, photo_id):
            return  # deleted meanwhile, already processed, or being processed
        status, error, faces = "done", None, 0
        try:
            data = get_storage(db).read_original(photo_id)
            if data is None:
                raise FaceEngineError("The image data is missing")
            detected = engine.detect_and_embed(data)
            db.execute(delete(FaceEmbedding).where(FaceEmbedding.photo_id == photo_id))
            for index, face in enumerate(detected):
                db.add(
                    FaceEmbedding(
                        photo_id=photo_id,
                        face_index=index,
                        embedding=face.embedding,
                        bbox={"x1": face.bbox.x1, "y1": face.bbox.y1, "x2": face.bbox.x2, "y2": face.bbox.y2},
                        det_score=face.det_score,
                        model_version=engine.model_version,
                    )
                )
            faces = len(detected)
        except FaceEngineError as exc:
            db.rollback()
            status, error = "failed", str(exc)[:300]
        except Exception:  # noqa: BLE001 - unexpected: log type only (no image/embedding data), show generic text
            db.rollback()
            logger.exception("Face processing crashed for photo %s", photo_id)
            status, error = "failed", "Unexpected error while analysing this photo"
        db.execute(
            update(Photo)
            .where(Photo.id == photo_id)
            .values(
                processing_status=status,
                processing_error=error,
                faces_detected=faces if status == "done" else None,
                processed_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
        if status == "done":
            try:
                matching_service.match_photo(db, photo_id)
            except Exception:  # noqa: BLE001 - a matching problem must not turn a processed photo into a failed one
                db.rollback()
                logger.exception("Matching failed for photo %s", photo_id)


def process_photos(photo_ids: list[uuid.UUID], session_factory: SessionFactory, engine: FaceEngine) -> None:
    for photo_id in photo_ids:
        process_photo(photo_id, session_factory, engine)


def recover_interrupted(session_factory: SessionFactory) -> int:
    """Photos left in 'processing' by a restart or crash would stay stuck forever (BackgroundTasks die with
    the process). Put them back to 'pending' so they are picked up again. Returns how many."""
    with session_factory() as db:
        result = db.execute(update(Photo).where(Photo.processing_status == "processing").values(processing_status="pending"))
        db.commit()
        return result.rowcount or 0


def resume_pending(session_factory: SessionFactory, engine: FaceEngine) -> int:
    """Process every photo (in any trip) still waiting, e.g. after a restart killed the background tasks.
    Failed photos are NOT retried here (a broken image would fail on every start); the organizer's Retry does that."""
    with session_factory() as db:
        ids = list(db.scalars(select(Photo.id).where(Photo.processing_status == "pending").order_by(Photo.created_at)))
    process_photos(ids, session_factory, engine)
    return len(ids)


def photos_needing_processing(db: Session, trip_id: uuid.UUID) -> list[uuid.UUID]:
    """Pending photos and failed ones (a retry); 'done' photos are left alone."""
    return list(
        db.scalars(
            select(Photo.id)
            .where(Photo.trip_id == trip_id, Photo.processing_status.in_(("pending", "failed")))
            .order_by(Photo.created_at)
        )
    )
