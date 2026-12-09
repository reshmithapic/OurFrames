import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.folder import Folder
from app.models.photo import Photo
from app.schemas.folder import FolderOut
from app.services.storage import StorageBackend
from app.utils import images


class FolderError(Exception):
    """Message is safe to show to the user."""


def folder_in_trip(db: Session, folder_id: uuid.UUID, trip_id: uuid.UUID) -> bool:
    return db.scalar(select(Folder.id).where(Folder.id == folder_id, Folder.trip_id == trip_id)) is not None


def list_folders(db: Session, trip_id: uuid.UUID) -> list[FolderOut]:
    folders = db.scalars(select(Folder).where(Folder.trip_id == trip_id).order_by(Folder.created_at, Folder.name)).all()
    counts = dict(db.execute(select(Photo.folder_id, func.count(Photo.id)).where(Photo.trip_id == trip_id).group_by(Photo.folder_id)).all())
    return [
        FolderOut(
            id=f.id, parent_id=f.parent_id, name=f.name, photo_count=counts.get(f.id, 0), has_banner=f.banner_type is not None
        )
        for f in folders
    ]


def root_photo_count(db: Session, trip_id: uuid.UUID) -> int:
    return db.scalar(select(func.count(Photo.id)).where(Photo.trip_id == trip_id, Photo.folder_id.is_(None))) or 0


def create_folder(db: Session, trip_id: uuid.UUID, name: str, parent_id: uuid.UUID | None) -> Folder:
    if parent_id is not None and not folder_in_trip(db, parent_id, trip_id):
        raise FolderError("Parent folder not found")
    clash = db.scalar(
        select(Folder.id).where(Folder.trip_id == trip_id, Folder.parent_id == parent_id, func.lower(Folder.name) == name.lower())
    )
    if clash is not None:
        raise FolderError("A folder with this name already exists here")
    folder = Folder(trip_id=trip_id, parent_id=parent_id, name=name)
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return folder


def subtree_ids(db: Session, folder: Folder) -> list[uuid.UUID]:
    ids = [folder.id]
    frontier = [folder.id]
    while frontier:
        children = db.scalars(select(Folder.id).where(Folder.parent_id.in_(frontier))).all()
        ids.extend(children)
        frontier = list(children)
    return ids


def delete_folder(db: Session, storage: StorageBackend, folder: Folder) -> None:
    """Deletes the folder, its sub-folders and every photo inside them."""
    ids = subtree_ids(db, folder)
    photo_ids = db.scalars(select(Photo.id).where(Photo.folder_id.in_(ids))).all()
    storage.delete_many(photo_ids)
    for photo in db.scalars(select(Photo).where(Photo.folder_id.in_(ids))).all():
        db.delete(photo)
    db.flush()
    db.delete(folder)
    db.commit()


def validate_banner(data: bytes, max_pixels: int) -> str:
    """Returns the content type, or raises FolderError."""
    try:
        return images.process_image(data, max_pixels, 64).content_type
    except images.InvalidImage as exc:
        raise FolderError(str(exc)) from exc
