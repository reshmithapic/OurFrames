import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class InvitationCreate(BaseModel):
    """How long the link works. Only these choices are offered."""

    days: Literal[7, 14, 30, 60] = 7


class InvitationCreated(BaseModel):
    id: uuid.UUID
    token: str  # shown exactly once: only its hash is stored
    join_path: str
    expires_at: datetime


class InvitationOut(BaseModel):
    id: uuid.UUID
    created_at: datetime
    expires_at: datetime
    status: Literal["active", "expired", "revoked"]


class InvitationPreview(BaseModel):
    trip_title: str
    organizer_name: str
    already_member: bool


class JoinResult(BaseModel):
    trip_id: uuid.UUID
    already_member: bool


class ConsentNotice(BaseModel):
    version: str
    purpose: str
    points: list[str]


class FaceStatus(BaseModel):
    consent_status: Literal["none", "granted", "withdrawn"]
    consent_current: bool  # granted for the *current* notice version
    selfie_count: int
    max_selfies: int
    notice: ConsentNotice


class ConsentIn(BaseModel):
    version: str


class SelfieResult(BaseModel):
    selfie_count: int
