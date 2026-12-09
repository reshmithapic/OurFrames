import uuid

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import GUEST_PASSWORD_HASH, create_session_token, read_session_token
from app.database.session import get_db
from app.models.photo import Photo
from app.models.photo_match import PhotoMatch
from app.models.trip import Trip
from app.models.trip_member import ROLE_ORGANIZER, TripMember
from app.models.user import User
from app.services import scan_gate


def read_existing_user(request: Request, db: Session) -> User | None:
    """The guest this browser already is, or None. Never creates one."""
    token = request.cookies.get(get_settings().session_cookie_name)
    user_id = read_session_token(token) if token else None
    return db.get(User, user_id) if user_id else None


def get_current_user(request: Request, response: Response, db: Session = Depends(get_db)) -> User:
    """No login: each browser is a guest. The first request creates a guest user and remembers it in a cookie."""
    settings = get_settings()
    user = read_existing_user(request, db)
    if user is None:
        guest_id = uuid.uuid4()
        user = User(id=guest_id, name="Guest", email=f"guest-{guest_id}@guest.local", password_hash=GUEST_PASSWORD_HASH)
        db.add(user)
        db.commit()
        response.set_cookie(
            key=settings.session_cookie_name,
            value=create_session_token(user.id),
            max_age=settings.session_hours * 3600,
            httponly=True,
            secure=settings.cookie_secure,
            samesite="lax",
            path="/",
        )
    return user


def require_account(user: User = Depends(get_current_user)) -> User:
    """Organizer actions need a real account (email + password); people who joined through a link are guests."""
    if user.password_hash == GUEST_PASSWORD_HASH:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in to continue")
    return user


class TripAccess:
    """A trip together with the current user's membership in it."""

    def __init__(self, trip: Trip, member: TripMember):
        self.trip = trip
        self.member = member

    @property
    def is_organizer(self) -> bool:
        return self.member.role == ROLE_ORGANIZER


def get_trip_access(
    trip_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TripAccess:
    """Every trip resource goes through this: non-members get 404, so a trip's existence is not leaked."""
    row = db.execute(
        select(Trip, TripMember)
        .join(TripMember, TripMember.trip_id == Trip.id)
        .where(Trip.id == trip_id, TripMember.user_id == user.id)
    ).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Trip not found")
    return TripAccess(trip=row[0], member=row[1])


def require_organizer(access: TripAccess = Depends(get_trip_access)) -> TripAccess:
    if not access.is_organizer:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the trip organizer can do this")
    return access


def require_scanned_organizer(access: TripAccess = Depends(require_organizer), db: Session = Depends(get_db)) -> TripAccess:
    """Album-level actions (list, upload, retry, ZIP): organizer only, and only after their own face scan."""
    if not scan_gate.album_unlocked(db, access.member):
        raise HTTPException(status.HTTP_403_FORBIDDEN, scan_gate.SCAN_REQUIRED_MESSAGE)
    return access


class PhotoAccess:
    def __init__(self, photo: Photo, member: TripMember):
        self.photo = photo
        self.member = member

    @property
    def is_organizer(self) -> bool:
        return self.member.role == ROLE_ORGANIZER


def can_view_photo(db: Session, member: TripMember, photo: Photo) -> bool:
    """The single place that decides who may see a photo.

    Organizers can see the whole album (access to photos is separate from biometric data), but only after their
    own face scan. Other members may see only photos matched to them: confirmed ones, and uncertain ones so they
    can answer "is this you?". A photo they rejected, or one with no match, is invisible (404)."""
    if member.role == ROLE_ORGANIZER:
        return scan_gate.album_unlocked(db, member)
    return (
        db.scalar(
            select(PhotoMatch.id).where(
                PhotoMatch.photo_id == photo.id,
                PhotoMatch.member_id == member.id,
                PhotoMatch.status.in_(("confirmed", "uncertain")),
            )
        )
        is not None
    )


def get_photo_access(
    photo_id: uuid.UUID,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PhotoAccess:
    """Used by every image/photo endpoint. Anything not allowed is a 404, never a 403, so the
    existence of other people's photos is not revealed."""
    row = db.execute(
        select(Photo, TripMember)
        .join(TripMember, TripMember.trip_id == Photo.trip_id)
        .where(Photo.id == photo_id, TripMember.user_id == user.id)
    ).first()
    if row is None or not can_view_photo(db, row[1], row[0]):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    return PhotoAccess(photo=row[0], member=row[1])


def require_photo_organizer(access: PhotoAccess = Depends(get_photo_access)) -> PhotoAccess:
    if not access.is_organizer:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the trip organizer can do this")
    return access
