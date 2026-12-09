import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import TripAccess, get_current_user, get_trip_access, require_organizer
from app.core.config import get_settings
from app.core.limiter import limiter
from app.database.session import get_db
from app.models.folder import Folder
from app.models.trip import Trip
from app.models.trip_member import ROLE_ORGANIZER, TripMember
from app.models.user import User
from app.schemas.folder import FolderCreate, FolderList, FolderOut, FolderRename
from app.services import folder_service
from app.services.storage import get_storage
from app.utils import images

router = APIRouter(tags=["folders"])


def _folder_for_member(folder_id: uuid.UUID, user: User, db: Session, organizer_only: bool) -> Folder:
    """A folder the current user belongs to through its trip. Anything else is a 404."""
    row = db.execute(
        select(Folder, TripMember).join(TripMember, TripMember.trip_id == Folder.trip_id).where(Folder.id == folder_id, TripMember.user_id == user.id)
    ).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Folder not found")
    if organizer_only and row[1].role != ROLE_ORGANIZER:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the organizer can do this")
    return row[0]


def get_member_folder(folder_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Folder:
    return _folder_for_member(folder_id, user, db, False)


def get_organizer_folder(folder_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Folder:
    return _folder_for_member(folder_id, user, db, True)


def _out(db: Session, folder: Folder) -> FolderOut:
    return next(f for f in folder_service.list_folders(db, folder.trip_id) if f.id == folder.id)


@router.get("/trips/{trip_id}/folders", response_model=FolderList)
def list_folders(access: TripAccess = Depends(get_trip_access), db: Session = Depends(get_db)):
    return FolderList(
        folders=folder_service.list_folders(db, access.trip.id), root_photo_count=folder_service.root_photo_count(db, access.trip.id)
    )


@router.post("/trips/{trip_id}/folders", response_model=FolderOut, status_code=status.HTTP_201_CREATED)
def create_folder(data: FolderCreate, access: TripAccess = Depends(require_organizer), db: Session = Depends(get_db)):
    try:
        folder = folder_service.create_folder(db, access.trip.id, data.name, data.parent_id)
    except folder_service.FolderError as exc:
        raise HTTPException(422, str(exc))
    return _out(db, folder)


@router.put("/folders/{folder_id}", response_model=FolderOut)
def rename_folder(data: FolderRename, folder: Folder = Depends(get_organizer_folder), db: Session = Depends(get_db)):
    folder.name = data.name
    db.commit()
    return _out(db, folder)


@router.delete("/folders/{folder_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_folder(folder: Folder = Depends(get_organizer_folder), db: Session = Depends(get_db)) -> None:
    folder_service.delete_folder(db, get_storage(db), folder)


# ---- banners (header picture of an event or a folder) --------------------------------------------

def _read_banner(file: UploadFile) -> tuple[bytes, str]:
    settings = get_settings()
    try:
        data = images.read_limited(file.file, settings.max_upload_bytes)
    except images.InvalidImage as exc:
        raise HTTPException(422, str(exc))
    if not data:
        raise HTTPException(422, "The file is empty")
    try:
        return data, folder_service.validate_banner(data, settings.max_image_pixels)
    except folder_service.FolderError as exc:
        raise HTTPException(422, str(exc))


def _banner_response(request: Request, data: bytes | None, media_type: str | None) -> Response:
    if data is None or media_type is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No banner")
    return Response(content=data, media_type=media_type, headers={"Cache-Control": "private, max-age=60", "X-Content-Type-Options": "nosniff"})


@router.put("/trips/{trip_id}/banner", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("30/minute")
def set_trip_banner(request: Request, file: UploadFile = File(...), access: TripAccess = Depends(require_organizer), db: Session = Depends(get_db)) -> None:
    access.trip.banner_data, access.trip.banner_type = _read_banner(file)
    db.commit()


@router.get("/trips/{trip_id}/banner")
def get_trip_banner(request: Request, access: TripAccess = Depends(get_trip_access)):
    trip: Trip = access.trip
    return _banner_response(request, trip.banner_data, trip.banner_type)


@router.put("/folders/{folder_id}/banner", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("30/minute")
def set_folder_banner(request: Request, file: UploadFile = File(...), folder: Folder = Depends(get_organizer_folder), db: Session = Depends(get_db)) -> None:
    folder.banner_data, folder.banner_type = _read_banner(file)
    db.commit()


@router.get("/folders/{folder_id}/banner")
def get_folder_banner(request: Request, folder: Folder = Depends(get_member_folder)):
    return _banner_response(request, folder.banner_data, folder.banner_type)
