"""Where image bytes live. Everything else in the app talks to this interface, so moving from
PostgreSQL BYTEA to object storage (S3, disk, ...) means writing one new class, not rewriting the app.

BYTEA limits worth knowing: images inflate database size and backups, every read pulls the bytes
through the database connection, and a single value is capped at 1 GB. Fine for a proof of concept."""

import uuid
from collections.abc import Iterable
from typing import Protocol

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models.photo import PhotoOriginal, PhotoThumbnail


class StorageBackend(Protocol):
    def save(self, photo_id: uuid.UUID, original: bytes, thumbnail: bytes) -> None: ...

    def read_original(self, photo_id: uuid.UUID) -> bytes | None: ...

    def read_thumbnail(self, photo_id: uuid.UUID) -> bytes | None: ...

    def delete_many(self, photo_ids: Iterable[uuid.UUID]) -> None: ...


class PostgresStorage:
    """Stores bytes in the same database transaction as the photo's metadata, so a photo and its
    image are saved (or discarded) together."""

    def __init__(self, db: Session):
        self._db = db

    def save(self, photo_id: uuid.UUID, original: bytes, thumbnail: bytes) -> None:
        self._db.add(PhotoOriginal(photo_id=photo_id, image_data=original))
        self._db.add(PhotoThumbnail(photo_id=photo_id, thumb_data=thumbnail))

    def read_original(self, photo_id: uuid.UUID) -> bytes | None:
        row = self._db.get(PhotoOriginal, photo_id)
        return row.image_data if row else None

    def read_thumbnail(self, photo_id: uuid.UUID) -> bytes | None:
        row = self._db.get(PhotoThumbnail, photo_id)
        return row.thumb_data if row else None

    def delete_many(self, photo_ids: Iterable[uuid.UUID]) -> None:
        ids = list(photo_ids)
        if not ids:
            return
        self._db.execute(delete(PhotoOriginal).where(PhotoOriginal.photo_id.in_(ids)))
        self._db.execute(delete(PhotoThumbnail).where(PhotoThumbnail.photo_id.in_(ids)))


def get_storage(db: Session) -> StorageBackend:
    return PostgresStorage(db)
