import uuid
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.photo import Photo
from app.models.trip import Trip
from app.models.member_face import MemberFace
from app.models.trip_member import ROLE_ORGANIZER, TripMember
from app.models.user import User
from app.schemas.trip import MemberOut, TripCreate, TripDetail, TripOut, TripUpdate
from app.services import audit_service, photo_service
from app.services.storage import get_storage


def _member_counts(db: Session, trip_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    if not trip_ids:
        return {}
    rows = db.execute(
        select(TripMember.trip_id, func.count(TripMember.id))
        .where(TripMember.trip_id.in_(trip_ids))
        .group_by(TripMember.trip_id)
    ).all()
    return {trip_id: count for trip_id, count in rows}


def to_trip_out(trip: Trip, my_role: str, member_count: int, photo_count: int = 0) -> TripOut:
    return TripOut(
        id=trip.id,
        title=trip.title,
        description=trip.description,
        start_date=trip.start_date,
        end_date=trip.end_date,
        organizer_id=trip.organizer_id,
        my_role=my_role,  # type: ignore[arg-type]
        member_count=member_count,
        photo_count=photo_count,
        has_banner=trip.banner_type is not None,
        created_at=trip.created_at,
    )


def create_trip(db: Session, user: User, data: TripCreate) -> TripOut:
    trip = Trip(
        title=data.title,
        description=data.description,
        start_date=data.start_date,
        end_date=data.end_date,
        organizer_id=user.id,
    )
    db.add(trip)
    db.flush()
    # The organizer is also a member (and can register a selfie like anyone else).
    db.add(TripMember(trip_id=trip.id, user_id=user.id, role=ROLE_ORGANIZER))
    audit_service.record(db, "trip.created", user_id=user.id, trip_id=trip.id)
    db.commit()
    db.refresh(trip)
    return to_trip_out(trip, ROLE_ORGANIZER, 1)


def list_trips(db: Session, user: User, limit: int | None = None) -> list[TripOut]:
    query = (
        select(Trip, TripMember.role)
        .join(TripMember, TripMember.trip_id == Trip.id)
        .where(TripMember.user_id == user.id)
        .order_by(Trip.created_at.desc())
    )
    if limit:
        query = query.limit(limit)
    rows = db.execute(query).all()
    counts = _member_counts(db, [trip.id for trip, _ in rows])
    # Only organizers see the whole album, so only their trips report a photo count.
    photos = photo_service.photo_counts(db, [trip.id for trip, role in rows if role == ROLE_ORGANIZER])
    return [to_trip_out(trip, role, counts.get(trip.id, 1), photos.get(trip.id, 0)) for trip, role in rows]


def trip_detail(db: Session, trip: Trip, member: TripMember) -> TripDetail:
    counts = _member_counts(db, [trip.id])
    photos = photo_service.photo_counts(db, [trip.id]) if member.role == ROLE_ORGANIZER else {}
    base = to_trip_out(trip, member.role, counts.get(trip.id, 1), photos.get(trip.id, 0))
    members = None
    if member.role == ROLE_ORGANIZER:
        rows = db.execute(
            select(TripMember, User.name)
            .join(User, User.id == TripMember.user_id)
            .where(TripMember.trip_id == trip.id)
            .order_by(TripMember.joined_at)
        ).all()
        with_selfie = set(db.scalars(select(MemberFace.member_id).where(MemberFace.member_id.in_([m.id for m, _ in rows]))))
        members = [
            MemberOut(
                id=m.id,
                user_id=m.user_id,
                name=name,
                role=m.role,  # type: ignore[arg-type]
                consent_status=m.consent_status,  # type: ignore[arg-type]
                has_selfie=m.id in with_selfie,
                joined_at=m.joined_at,
            )
            for m, name in rows
        ]
    return TripDetail(**base.model_dump(), members=members)


def update_trip(db: Session, trip: Trip, data: TripUpdate) -> Trip:
    changes = data.model_dump(exclude_unset=True)
    # Validate the resulting date range, not just the fields sent.
    start = changes.get("start_date", trip.start_date)
    end = changes.get("end_date", trip.end_date)
    if start and end and end < start:
        raise ValueError("End date must not be before the start date")
    for field, value in changes.items():
        if field == "title" and value is None:
            continue
        setattr(trip, field, value)
    db.commit()
    db.refresh(trip)
    return trip


def delete_trip(db: Session, user: User, trip: Trip) -> None:
    trip_id = trip.id
    # Image bytes go through the storage interface, so this stays correct if storage moves off PostgreSQL.
    photo_ids = db.scalars(select(Photo.id).where(Photo.trip_id == trip_id)).all()
    get_storage(db).delete_many(photo_ids)
    db.delete(trip)  # cascades to memberships and photo rows (faces/matches/favourites in later phases)
    audit_service.record(db, "trip.deleted", user_id=user.id, trip_id=trip_id)
    db.commit()


def dashboard(db: Session, user: User) -> tuple[list[TripOut], int]:
    """All the user's trips plus the total number of distinct participants across them."""
    trips = list_trips(db, user)
    trip_ids = [t.id for t in trips]
    participants = 0
    if trip_ids:
        participants = db.scalar(
            select(func.count(func.distinct(TripMember.user_id))).where(TripMember.trip_id.in_(trip_ids))
        ) or 0
    return trips, participants


def is_active(trip: TripOut, today: date) -> bool:
    return trip.end_date is None or trip.end_date >= today
