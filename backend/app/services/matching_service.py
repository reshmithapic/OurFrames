"""Face matching: exact cosine similarity in NumPy, always scoped to ONE trip.

Embeddings are L2-normalised, so cosine similarity is a dot product. Matching is a pure function of the
stored embeddings, so it can run in a request, a background task, or a worker.
A photo is only ever compared with members of its own trip; embeddings from different model versions
are never compared with each other.
"""
import logging
import uuid
from collections import defaultdict

import numpy as np
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.face_embedding import FaceEmbedding
from app.models.member_face import MemberFace
from app.models.photo import Photo
from app.models.photo_match import PhotoMatch
from app.models.trip_member import TripMember
from app.services import favourite_service

logger = logging.getLogger(__name__)


def classify(score: float) -> str | None:
    s = get_settings()
    if score >= s.match_confirm_threshold:
        return "confirmed"
    if score >= s.match_uncertain_threshold:
        return "uncertain"
    return None  # not a match: nothing is stored


def _best_scores(faces: list[list[float]], selfies: list[list[float]]) -> float:
    return float((np.asarray(faces, dtype=np.float32) @ np.asarray(selfies, dtype=np.float32).T).max())


def _apply(db: Session, row: PhotoMatch | None, photo_id: uuid.UUID, member_id: uuid.UUID, score: float | None) -> None:
    """Insert/update/remove one automatic match, never touching rows the member decided on.
    `row` is the existing match for this (photo, member), loaded in bulk by the caller (no query per pair)."""
    status = classify(score) if score is not None else None
    if row is not None:
        if row.user_decided or row.status == "rejected":
            return
        if status is None:
            db.delete(row)
        else:
            row.score, row.status = score, status
    elif status is not None:
        db.add(PhotoMatch(photo_id=photo_id, member_id=member_id, score=score, status=status))


def _selfies_by_member(db: Session, trip_id: uuid.UUID, only_member: uuid.UUID | None = None):
    q = (
        select(MemberFace.member_id, MemberFace.embedding, MemberFace.model_version)
        .join(TripMember, TripMember.id == MemberFace.member_id)
        .where(TripMember.trip_id == trip_id, TripMember.consent_status == "granted")
    )
    if only_member is not None:
        q = q.where(MemberFace.member_id == only_member)
    out: dict[tuple[uuid.UUID, str], list[list[float]]] = defaultdict(list)
    for member_id, emb, version in db.execute(q):
        out[(member_id, version)].append(emb)
    return out


def match_photo(db: Session, photo_id: uuid.UUID) -> None:
    """A photo was (re)processed: compare its faces with every consenting member of the same trip."""
    photo = db.get(Photo, photo_id)
    if photo is None:
        return
    faces_by_version: dict[str, list[list[float]]] = defaultdict(list)
    for emb, version in db.execute(
        select(FaceEmbedding.embedding, FaceEmbedding.model_version).where(FaceEmbedding.photo_id == photo_id)
    ):
        faces_by_version[version].append(emb)
    scores: dict[uuid.UUID, float] = {}
    for (member_id, version), selfies in _selfies_by_member(db, photo.trip_id).items():
        faces = faces_by_version.get(version)
        if faces:
            scores[member_id] = max(scores.get(member_id, -1.0), _best_scores(faces, selfies))
    members_in_trip = set(db.scalars(select(TripMember.id).where(TripMember.trip_id == photo.trip_id)))
    existing = {m.member_id: m for m in db.scalars(select(PhotoMatch).where(PhotoMatch.photo_id == photo_id))}
    for member_id in members_in_trip:
        _apply(db, existing.get(member_id), photo_id, member_id, scores.get(member_id))
    db.flush()
    favourite_service.prune_unviewable(db, list(members_in_trip))
    db.commit()


def match_member(db: Session, member_id: uuid.UUID) -> None:
    """A member registered a selfie: compare it with every processed photo of their trip."""
    member = db.get(TripMember, member_id)
    if member is None or member.consent_status != "granted":
        return
    selfies = _selfies_by_member(db, member.trip_id, only_member=member_id)
    faces_by_photo: dict[tuple[uuid.UUID, str], list[list[float]]] = defaultdict(list)
    rows = db.execute(
        select(FaceEmbedding.photo_id, FaceEmbedding.embedding, FaceEmbedding.model_version)
        .join(Photo, Photo.id == FaceEmbedding.photo_id)
        .where(Photo.trip_id == member.trip_id)
    )
    for photo_id, emb, version in rows:
        faces_by_photo[(photo_id, version)].append(emb)
    best: dict[uuid.UUID, float] = {}
    for (photo_id, version), faces in faces_by_photo.items():
        if (member_id, version) in selfies:
            best[photo_id] = max(best.get(photo_id, -1.0), _best_scores(faces, selfies[(member_id, version)]))
    photo_ids = set(db.scalars(select(Photo.id).where(Photo.trip_id == member.trip_id)))
    existing = {m.photo_id: m for m in db.scalars(select(PhotoMatch).where(PhotoMatch.member_id == member_id))}
    for photo_id in photo_ids:
        _apply(db, existing.get(photo_id), photo_id, member_id, best.get(photo_id))
    db.flush()
    favourite_service.prune_unviewable(db, [member_id])
    db.commit()


def clear_member_matches(db: Session, member_id: uuid.UUID) -> None:
    """Consent withdrawn / selfies deleted: every match of this member goes (including their own decisions)."""
    db.execute(delete(PhotoMatch).where(PhotoMatch.member_id == member_id))
    db.flush()
    favourite_service.prune_unviewable(db, [member_id])


def decide(db: Session, member: TripMember, photo_id: uuid.UUID, decision: str) -> bool:
    """The member confirms ('confirm') or rejects ('reject') one of their own matches."""
    row = db.scalar(
        select(PhotoMatch).where(
            PhotoMatch.photo_id == photo_id, PhotoMatch.member_id == member.id, PhotoMatch.status != "rejected"
        )
    )
    if row is None:
        return False
    row.status = "confirmed" if decision == "confirm" else "rejected"
    row.user_decided = True
    db.flush()
    favourite_service.prune_unviewable(db, [member.id])
    db.commit()
    return True
