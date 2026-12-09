import uuid
from typing import BinaryIO

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.favourite import Favourite
from app.models.photo import Photo
from app.models.trip import Trip
from app.models.user import User
from app.schemas.photo import PhotoOut, PhotoPage, UploadItemResult, UploadResponse
from app.services import audit_service, favourite_service
from app.services.storage import StorageBackend
from app.utils import images


class UploadFile:
    """What the service needs from an uploaded file (keeps the service independent of FastAPI)."""

    def __init__(self, filename: str | None, stream: BinaryIO):
        self.filename = filename
        self.stream = stream


def to_photo_out(photo: Photo, is_favourite: bool = False) -> PhotoOut:
    return PhotoOut(
        id=photo.id,
        folder_id=photo.folder_id,
        file_name=photo.file_name,
        content_type=photo.content_type,
        file_size=photo.file_size,
        width=photo.width,
        height=photo.height,
        processing_status=photo.processing_status,  # type: ignore[arg-type]
        faces_detected=photo.faces_detected,
        processing_error=photo.processing_error,
        is_favourite=is_favourite,
        created_at=photo.created_at,
        thumbnail_url=f"/api/photos/{photo.id}/thumbnail",
        image_url=f"/api/photos/{photo.id}/image",
    )


def photo_counts(db: Session, trip_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not trip_ids:
        return {}
    rows = db.execute(
        select(Photo.trip_id, func.count(Photo.id)).where(Photo.trip_id.in_(trip_ids)).group_by(Photo.trip_id)
    ).all()
    return {trip_id: count for trip_id, count in rows}


def _upload_one(
    db: Session, storage: StorageBackend, user: User, trip: Trip, file: UploadFile, folder_id: uuid.UUID | None = None
) -> UploadItemResult:
    settings = get_settings()
    name = images.sanitize_filename(file.filename)
    try:
        data = images.read_limited(file.stream, settings.max_upload_bytes)
        if not data:
            raise images.InvalidImage("The file is empty")
        processed = images.process_image(data, settings.max_image_pixels, settings.thumbnail_size)
    except images.InvalidImage as exc:
        return UploadItemResult(file_name=name, status="rejected", error=str(exc))

    already = db.scalar(select(Photo).where(Photo.trip_id == trip.id, Photo.image_hash == processed.sha256))
    if already is not None:
        return UploadItemResult(file_name=name, status="duplicate", photo=to_photo_out(already))

    count = db.scalar(select(func.count(Photo.id)).where(Photo.trip_id == trip.id)) or 0
    if count >= settings.max_photos_per_trip:
        return UploadItemResult(
            file_name=name, status="rejected", error=f"This trip already has the maximum of {settings.max_photos_per_trip} photos"
        )

    photo = Photo(
        trip_id=trip.id,
        folder_id=folder_id,
        uploaded_by=user.id,
        file_name=name,
        content_type=processed.content_type,
        file_size=len(data),
        width=processed.width,
        height=processed.height,
        image_hash=processed.sha256,
    )
    db.add(photo)
    try:
        db.flush()
        storage.save(photo.id, data, processed.thumbnail)  # same transaction as the metadata
        db.commit()
    except IntegrityError:
        # A concurrent upload of the identical file won the race.
        db.rollback()
        existing = db.scalar(select(Photo).where(Photo.trip_id == trip.id, Photo.image_hash == processed.sha256))
        if existing is not None:
            return UploadItemResult(file_name=name, status="duplicate", photo=to_photo_out(existing))
        return UploadItemResult(file_name=name, status="rejected", error="Could not save this photo")
    db.refresh(photo)
    return UploadItemResult(file_name=name, status="uploaded", photo=to_photo_out(photo))


def upload_photos(
    db: Session, storage: StorageBackend, user: User, trip: Trip, files: list[UploadFile], folder_id: uuid.UUID | None = None
) -> UploadResponse:
    """One bad file never aborts the others: each file is validated and committed on its own."""
    results = [_upload_one(db, storage, user, trip, f, folder_id) for f in files]
    uploaded = sum(r.status == "uploaded" for r in results)
    if uploaded:
        audit_service.record(db, "photos.uploaded", user_id=user.id, trip_id=trip.id, detail={"count": uploaded})
        db.commit()
    return UploadResponse(
        results=results,
        uploaded=uploaded,
        duplicates=sum(r.status == "duplicate" for r in results),
        rejected=sum(r.status == "rejected" for r in results),
    )


def list_photos(
    db: Session,
    trip_id: uuid.UUID,
    limit: int,
    offset: int,
    member_id: uuid.UUID,
    favourites_only: bool = False,
    folder: uuid.UUID | str | None = None,
) -> PhotoPage:
    """folder: None = the whole event, \"root\" = photos not in any folder, a UUID = that folder."""
    base = select(Photo).where(Photo.trip_id == trip_id)
    if folder == "root":
        base = base.where(Photo.folder_id.is_(None))
    elif folder is not None:
        base = base.where(Photo.folder_id == folder)
    if favourites_only:
        base = base.join(Favourite, (Favourite.photo_id == Photo.id) & (Favourite.member_id == member_id))
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    rows = db.scalars(base.order_by(Photo.created_at.desc(), Photo.id).limit(limit).offset(offset)).all()
    favs = favourite_service.favourite_ids(db, member_id, [p.id for p in rows])
    status_rows = db.execute(
        select(Photo.processing_status, func.count(Photo.id)).where(Photo.trip_id == trip_id).group_by(Photo.processing_status)
    ).all()
    return PhotoPage(
        items=[to_photo_out(p, p.id in favs) for p in rows],
        total=total,
        limit=limit,
        offset=offset,
        status_counts={status: n for status, n in status_rows},
        favourite_count=db.scalar(
            select(func.count(Favourite.id)).join(Photo, Photo.id == Favourite.photo_id).where(Favourite.member_id == member_id, Photo.trip_id == trip_id)
        )
        or 0,
    )


def delete_photo(db: Session, storage: StorageBackend, user: User, photo: Photo) -> None:
    """Removes the photo, its image bytes, and (in later phases) its faces, matches and favourites."""
    photo_id, trip_id = photo.id, photo.trip_id
    storage.delete_many([photo_id])
    db.delete(photo)
    audit_service.record(db, "photo.deleted", user_id=user.id, trip_id=trip_id)
    db.commit()
