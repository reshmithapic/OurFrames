import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

ProcessingStatus = Literal["pending", "processing", "done", "failed"]


class PhotoOut(BaseModel):
    """Photo metadata. Never contains image bytes: images are fetched from the URLs below."""

    id: uuid.UUID
    folder_id: uuid.UUID | None = None
    file_name: str
    content_type: str
    file_size: int
    width: int
    height: int
    processing_status: ProcessingStatus
    faces_detected: int | None
    processing_error: str | None = None
    is_favourite: bool = False  # the current member's own favourite flag
    created_at: datetime
    thumbnail_url: str
    image_url: str


class PhotoPage(BaseModel):
    items: list[PhotoOut]
    total: int
    limit: int
    offset: int
    status_counts: dict[str, int]
    favourite_count: int = 0  # the current member's favourites in this trip


class UploadItemResult(BaseModel):
    file_name: str
    status: Literal["uploaded", "duplicate", "rejected"]
    photo: PhotoOut | None = None
    error: str | None = None


class UploadResponse(BaseModel):
    results: list[UploadItemResult]
    uploaded: int
    duplicates: int
    rejected: int
