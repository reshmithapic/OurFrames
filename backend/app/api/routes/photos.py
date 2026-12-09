import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import (
    PhotoAccess,
    TripAccess,
    get_current_user,
    get_photo_access,
    require_photo_organizer,
    require_scanned_organizer,
)
from app.ai.face_engine import FaceEngine
from app.api.ai_deps import get_face_engine, get_session_factory
from app.core.config import get_settings
from app.core.limiter import limiter
from app.database.session import get_db
from app.models.user import User
from app.schemas.photo import PhotoPage, UploadResponse
from app.services import face_processing, favourite_service, folder_service, photo_service
from app.services.storage import get_storage

router = APIRouter(tags=["photos"])

_IMAGE_HEADERS = {
    "Cache-Control": "private, max-age=86400",  # private: never stored by shared caches
    "X-Content-Type-Options": "nosniff",
}


@router.post("/trips/{trip_id}/photos", response_model=UploadResponse)
@limiter.limit("120/minute")
def upload_photos(
    request: Request,
    background: BackgroundTasks,
    files: list[UploadFile] = File(...),
    folder_id: uuid.UUID | None = Form(None),
    access: TripAccess = Depends(require_scanned_organizer),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    session_factory=Depends(get_session_factory),
    engine: FaceEngine = Depends(get_face_engine),
):
    """Organizer only. Each file is validated independently; the response reports every file."""
    limit = get_settings().max_files_per_request
    if len(files) > limit:
        raise HTTPException(413, f"Upload at most {limit} files per request")
    if folder_id is not None and not folder_service.folder_in_trip(db, folder_id, access.trip.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Folder not found")
    wrapped = [photo_service.UploadFile(f.filename, f.file) for f in files]
    result = photo_service.upload_photos(db, get_storage(db), user, access.trip, wrapped, folder_id)
    new_ids = [r.photo.id for r in result.results if r.status == "uploaded" and r.photo]
    if new_ids:  # runs after the response is sent; the UI polls processing_status
        background.add_task(face_processing.process_photos, new_ids, session_factory, engine)
    return result


@router.post("/trips/{trip_id}/photos/process", status_code=status.HTTP_202_ACCEPTED)
def process_pending_photos(
    background: BackgroundTasks,
    access: TripAccess = Depends(require_scanned_organizer),
    db: Session = Depends(get_db),
    session_factory=Depends(get_session_factory),
    engine: FaceEngine = Depends(get_face_engine),
) -> dict[str, int]:
    """Organizer only: (re)try face detection for pending and failed photos."""
    ids = face_processing.photos_needing_processing(db, access.trip.id)
    if ids:
        background.add_task(face_processing.process_photos, ids, session_factory, engine)
    return {"queued": len(ids)}


@router.get("/trips/{trip_id}/photos", response_model=PhotoPage)
def list_photos(
    limit: int = Query(48, ge=1, le=100),
    offset: int = Query(0, ge=0),
    favourites: bool = Query(False, description="Only the organizer's own favourites"),
    folder_id: str | None = Query(None, description="A folder id, or 'root' for photos outside any folder; omit for all"),
    access: TripAccess = Depends(require_scanned_organizer),
    db: Session = Depends(get_db),
):
    """Organizer only (after their own face scan): the full album, newest first. Metadata only; no image bytes."""
    return photo_service.list_photos(db, access.trip.id, limit, offset, access.member.id, favourites, _folder_filter(folder_id))


def _folder_filter(value: str | None) -> uuid.UUID | str | None:
    if value is None or value == "root":
        return value
    try:
        return uuid.UUID(value)
    except ValueError:
        raise HTTPException(422, "Invalid folder id")


def _image_response(request: Request, data: bytes | None, media_type: str, etag: str) -> Response:
    if data is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    headers = {**_IMAGE_HEADERS, "ETag": f'"{etag}"'}
    if request.headers.get("if-none-match") == headers["ETag"]:
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)
    return Response(content=data, media_type=media_type, headers=headers)


@router.get("/photos/{photo_id}/thumbnail")
def get_thumbnail(request: Request, access: PhotoAccess = Depends(get_photo_access), db: Session = Depends(get_db)):
    data = get_storage(db).read_thumbnail(access.photo.id)
    return _image_response(request, data, "image/jpeg", f"{access.photo.image_hash[:32]}-t")


@router.get("/photos/{photo_id}/image")
def get_image(request: Request, access: PhotoAccess = Depends(get_photo_access), db: Session = Depends(get_db)):
    data = get_storage(db).read_original(access.photo.id)
    return _image_response(request, data, access.photo.content_type, access.photo.image_hash[:32])


@router.delete("/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_photo(
    access: PhotoAccess = Depends(require_photo_organizer),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    photo_service.delete_photo(db, get_storage(db), user, access.photo)


@router.put("/photos/{photo_id}/favourite", status_code=status.HTTP_204_NO_CONTENT)
def add_favourite(access: PhotoAccess = Depends(get_photo_access), db: Session = Depends(get_db)) -> None:
    """Any member, for any photo they are allowed to see (anything else is a 404)."""
    favourite_service.set_favourite(db, access.member, access.photo.id, True)


@router.delete("/photos/{photo_id}/favourite", status_code=status.HTTP_204_NO_CONTENT)
def remove_favourite(access: PhotoAccess = Depends(get_photo_access), db: Session = Depends(get_db)) -> None:
    favourite_service.set_favourite(db, access.member, access.photo.id, False)
