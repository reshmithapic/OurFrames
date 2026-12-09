import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


def _strip(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


class _TripDates(BaseModel):
    start_date: date | None = None
    end_date: date | None = None

    @model_validator(mode="after")
    def _end_not_before_start(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("End date must not be before the start date")
        return self


class TripCreate(_TripDates):
    title: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)

    _strip_title = field_validator("title")(lambda v: v.strip())
    _strip_desc = field_validator("description")(_strip)

    @field_validator("title")
    @classmethod
    def _title_not_blank(cls, value: str) -> str:
        if not value:
            raise ValueError("Title must not be blank")
        return value


class TripUpdate(_TripDates):
    """Partial update: only fields that are sent are changed."""

    title: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("title")
    @classmethod
    def _title_not_blank(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("Title must not be blank")
        return value.strip() if value else value

    _strip_desc = field_validator("description")(_strip)


class MemberOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    role: Literal["organizer", "member"]
    consent_status: Literal["none", "granted", "withdrawn"]
    has_selfie: bool = False  # whether a face template exists; the template itself is never exposed
    joined_at: datetime


class TripOut(BaseModel):
    id: uuid.UUID
    title: str
    description: str | None
    start_date: date | None
    end_date: date | None
    organizer_id: uuid.UUID
    my_role: Literal["organizer", "member"]
    member_count: int
    photo_count: int  # 0 until photo upload exists (Phase 3)
    has_banner: bool = False
    created_at: datetime


class TripDetail(TripOut):
    # Only the organizer receives the member list.
    members: list[MemberOut] | None = None


class DashboardStats(BaseModel):
    total_trips: int
    active_trips: int
    total_photos: int
    total_participants: int
    recent_trips: list[TripOut]
