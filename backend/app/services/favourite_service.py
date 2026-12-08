import uuid

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.favourite import Favourite
from app.models.photo_match import PhotoMatch
from app.models.trip_member import ROLE_ORGANIZER, TripMember


def favourite_ids(db: Session, member_id: uuid.UUID, photo_ids: list[uuid.UUID]) -> set[uuid.UUID]:
    if not photo_ids:
        return set()
    return set(db.scalars(select(Favourite.photo_id).where(Favourite.member_id == member_id, Favourite.photo_id.in_(photo_ids))))


def set_favourite(db: Session, member: TripMember, photo_id: uuid.UUID, on: bool) -> None:
    """Idempotent. The caller has already checked that the member may see the photo."""
    if on:
        db.add(Favourite(member_id=member.id, photo_id=photo_id))
        try:
            db.commit()
        except IntegrityError:  # already a favourite (or a parallel request): fine
            db.rollback()
    else:
        db.execute(delete(Favourite).where(Favourite.member_id == member.id, Favourite.photo_id == photo_id))
        db.commit()


def prune_unviewable(db: Session, member_ids: list[uuid.UUID]) -> None:
    """Drops favourites of photos a (non-organizer) member can no longer see. The caller commits."""
    for member_id in member_ids:
        member = db.get(TripMember, member_id)
        if member is None or member.role == ROLE_ORGANIZER:
            continue  # the organizer keeps album access, so their favourites stay valid
        visible = select(PhotoMatch.photo_id).where(PhotoMatch.member_id == member_id, PhotoMatch.status.in_(("confirmed", "uncertain")))
        db.execute(delete(Favourite).where(Favourite.member_id == member_id, Favourite.photo_id.not_in(visible)))
