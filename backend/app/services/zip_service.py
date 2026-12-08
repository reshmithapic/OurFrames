"""ZIP downloads, streamed: only one original is in memory at a time, and nothing is written to disk.

Photos are already compressed (JPEG/WEBP/PNG), so entries are stored without extra compression
(fast, and no CPU spent for no gain). The generator opens its own database sessions because the
request's session is closed before a streaming response finishes."""
import io
import logging
import re
import unicodedata
import uuid
import zipfile
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.favourite import Favourite
from app.models.photo import Photo
from app.models.photo_match import PhotoMatch
from app.services.storage import get_storage
from app.utils import images

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Entry:
    photo_id: uuid.UUID
    name: str  # unique within the archive
    created_at: datetime


def album_entries(db: Session, trip_id: uuid.UUID, member_id: uuid.UUID, favourites_only: bool) -> list[Entry]:
    """Organizer: the whole album, or only their own favourites."""
    q = select(Photo).where(Photo.trip_id == trip_id)
    if favourites_only:
        q = q.join(Favourite, (Favourite.photo_id == Photo.id) & (Favourite.member_id == member_id))
    return _entries(db.scalars(q.order_by(Photo.created_at, Photo.id)).all())


def my_entries(db: Session, trip_id: uuid.UUID, member_id: uuid.UUID, favourites_only: bool) -> list[Entry]:
    """Any member: photos matched to them and confirmed ('uncertain' and rejected ones are never included)."""
    q = (
        select(Photo)
        .join(PhotoMatch, PhotoMatch.photo_id == Photo.id)
        .where(PhotoMatch.member_id == member_id, PhotoMatch.status == "confirmed", Photo.trip_id == trip_id)
    )
    if favourites_only:
        q = q.join(Favourite, (Favourite.photo_id == Photo.id) & (Favourite.member_id == member_id))
    return _entries(db.scalars(q.order_by(Photo.created_at, Photo.id)).all())


def _entries(photos) -> list[Entry]:
    used: set[str] = set()
    out = []
    for p in photos:
        name = images.sanitize_filename(p.file_name)
        stem, dot, ext = name.rpartition(".")
        if not dot:
            stem, ext = name, ""
        candidate, n = name, 1
        while candidate.lower() in used:  # a.jpg, a (2).jpg, a (3).jpg ... (case-insensitive: Windows/macOS)
            n += 1
            candidate = f"{stem} ({n}){dot}{ext}"
        used.add(candidate.lower())
        out.append(Entry(p.id, candidate, p.created_at))
    return out


class _Sink(io.RawIOBase):
    """Collects what zipfile writes so it can be handed to the HTTP response chunk by chunk."""

    def __init__(self) -> None:
        self._chunks: list[bytes] = []
        self._pos = 0

    def writable(self) -> bool:
        return True

    def write(self, data) -> int:
        self._chunks.append(bytes(data))
        self._pos += len(data)
        return len(data)

    def tell(self) -> int:
        return self._pos

    def drain(self) -> bytes:
        out, self._chunks = b"".join(self._chunks), []
        return out


def _date_time(dt: datetime) -> tuple[int, int, int, int, int, int]:
    dt = dt if dt.year >= 1980 else datetime(1980, 1, 1)
    return (dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second)


def stream_zip(session_factory: Callable[[], Session], entries: list[Entry]) -> Iterator[bytes]:
    sink = _Sink()
    with zipfile.ZipFile(sink, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as archive:
        for entry in entries:
            with session_factory() as db:
                data = get_storage(db).read_original(entry.photo_id)
            if data is None:  # deleted while the download was running
                logger.info("Skipping photo %s in ZIP: no longer exists", entry.photo_id)
                continue
            info = zipfile.ZipInfo(entry.name, _date_time(entry.created_at))
            info.compress_type = zipfile.ZIP_STORED
            info.external_attr = 0o644 << 16
            archive.writestr(info, data)
            del data
            chunk = sink.drain()
            if chunk:
                yield chunk
    yield sink.drain()  # central directory written when the archive closes


def archive_filename(title: str, label: str) -> str:
    """A safe ASCII file name such as 'Goa_trip-my-photos.zip'."""
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^A-Za-z0-9]+", "_", ascii_title).strip("_")[:60] or "trip"
    return f"{slug}-{label}.zip"
