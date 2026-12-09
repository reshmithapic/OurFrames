import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.ai.face_engine import FaceEngine, FaceEngineError, ImageUnreadable
from app.core.config import get_settings
from app.models.invitation import TripInvitation
from app.models.member_face import MemberFace
from app.models.trip import Trip
from app.models.trip_member import ROLE_MEMBER, TripMember
from app.models.user import User
from app.schemas.membership import ConsentNotice, FaceStatus, InvitationCreated, InvitationOut
from app.services import audit_service, matching_service
from app.utils import images

CONSENT_VERSION = "1.0"
CONSENT_PURPOSE = "Recognise me in this trip's photos so I get my own gallery"
CONSENT_NOTICE = ConsentNotice(
    version=CONSENT_VERSION,
    purpose=CONSENT_PURPOSE,
    points=[
        "We compute a numeric face template from the selfie you take. The selfie image itself is not stored.",
        "The template is used only to find you in this trip's photos, and only within this trip.",
        "The trip organizer can see every photo in the album, but never your face template.",
        "You can withdraw at any time: your templates and your photo matches are deleted immediately.",
    ],
)


class MembershipError(Exception):
    """Message is safe to show to the user."""

    def __init__(self, message: str, status_code: int = 422):
        super().__init__(message)
        self.status_code = status_code


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)  # SQLite returns naive datetimes


def _status(inv: TripInvitation, now: datetime) -> str:
    if inv.revoked_at is not None:
        return "revoked"
    return "expired" if _aware(inv.expires_at) <= now else "active"


# ---- invitations -------------------------------------------------------------------------------

def create_invitation(db: Session, user: User, trip: Trip, days: int | None = None) -> InvitationCreated:
    token = secrets.token_urlsafe(9)  # 12 characters (72 bits): short for sharing, rate-limited, expires
    inv = TripInvitation(
        trip_id=trip.id,
        created_by=user.id,
        token_hash=_hash(token),
        expires_at=datetime.now(timezone.utc) + timedelta(days=days or get_settings().invite_days),
    )
    db.add(inv)
    audit_service.record(db, "invitation.created", user_id=user.id, trip_id=trip.id)
    db.commit()
    return InvitationCreated(id=inv.id, token=token, join_path=f"/photos/{token}", expires_at=inv.expires_at)


def list_invitations(db: Session, trip_id: uuid.UUID) -> list[InvitationOut]:
    now = datetime.now(timezone.utc)
    rows = db.scalars(
        select(TripInvitation).where(TripInvitation.trip_id == trip_id).order_by(TripInvitation.created_at.desc())
    ).all()
    return [
        InvitationOut(id=i.id, created_at=i.created_at, expires_at=i.expires_at, status=_status(i, now))  # type: ignore[arg-type]
        for i in rows
    ]


def revoke_invitation(db: Session, user: User, trip_id: uuid.UUID, invitation_id: uuid.UUID) -> bool:
    inv = db.scalar(select(TripInvitation).where(TripInvitation.id == invitation_id, TripInvitation.trip_id == trip_id))
    if inv is None:
        return False
    if inv.revoked_at is None:
        inv.revoked_at = datetime.now(timezone.utc)
        audit_service.record(db, "invitation.revoked", user_id=user.id, trip_id=trip_id)
        db.commit()
    return True


def find_valid_invitation(db: Session, token: str) -> TripInvitation | None:
    """Unknown, expired and revoked tokens are indistinguishable to the caller."""
    inv = db.scalar(select(TripInvitation).where(TripInvitation.token_hash == _hash(token)))
    if inv is None or _status(inv, datetime.now(timezone.utc)) != "active":
        return None
    return inv


def is_member(db: Session, trip_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    return db.scalar(select(TripMember.id).where(TripMember.trip_id == trip_id, TripMember.user_id == user_id)) is not None


def accept_invitation(db: Session, user: User, inv: TripInvitation) -> bool:
    """Returns True if the user was already a member. Joining twice is harmless."""
    if is_member(db, inv.trip_id, user.id):
        return True
    db.add(TripMember(trip_id=inv.trip_id, user_id=user.id, role=ROLE_MEMBER))
    audit_service.record(db, "member.joined", user_id=user.id, trip_id=inv.trip_id)
    try:
        db.commit()
    except IntegrityError:  # double click / parallel request: the other one won
        db.rollback()
        return True
    return False


# ---- consent and selfies -----------------------------------------------------------------------

def selfie_count(db: Session, member_id: uuid.UUID) -> int:
    return db.scalar(select(func.count(MemberFace.id)).where(MemberFace.member_id == member_id)) or 0


def face_status(db: Session, member: TripMember) -> FaceStatus:
    return FaceStatus(
        consent_status=member.consent_status,  # type: ignore[arg-type]
        consent_current=member.consent_status == "granted" and member.consent_version == CONSENT_VERSION,
        selfie_count=selfie_count(db, member.id),
        max_selfies=get_settings().max_selfies_per_member,
        notice=CONSENT_NOTICE,
    )


def grant_consent(db: Session, user: User, member: TripMember, version: str) -> None:
    if version != CONSENT_VERSION:
        raise MembershipError("This consent notice is out of date. Reload the page and read the current one.")
    member.consent_status = "granted"
    member.consent_version = CONSENT_VERSION
    member.consent_purpose = CONSENT_PURPOSE
    member.consent_timestamp = datetime.now(timezone.utc)
    audit_service.record(db, "consent.granted", user_id=user.id, trip_id=member.trip_id, detail={"version": version})
    db.commit()


def withdraw_consent(db: Session, user: User, member: TripMember) -> None:
    """Deletes the member's face templates and all their photo matches."""
    db.execute(delete(MemberFace).where(MemberFace.member_id == member.id))
    matching_service.clear_member_matches(db, member.id)
    member.consent_status = "withdrawn"
    member.consent_timestamp = datetime.now(timezone.utc)
    audit_service.record(db, "consent.withdrawn", user_id=user.id, trip_id=member.trip_id)
    db.commit()


def delete_selfies(db: Session, user: User, member: TripMember) -> None:
    db.execute(delete(MemberFace).where(MemberFace.member_id == member.id))
    matching_service.clear_member_matches(db, member.id)
    audit_service.record(db, "selfies.deleted", user_id=user.id, trip_id=member.trip_id)
    db.commit()


def register_selfie(db: Session, engine: FaceEngine, user: User, member: TripMember, data: bytes) -> int:
    settings = get_settings()
    if member.consent_status != "granted" or member.consent_version != CONSENT_VERSION:
        raise MembershipError("Please give your consent for face recognition first.", 403)
    if selfie_count(db, member.id) >= settings.max_selfies_per_member:
        raise MembershipError(f"You can register at most {settings.max_selfies_per_member} selfies. Delete them to start over.")
    try:
        processed = images.process_image(data, settings.max_image_pixels, settings.thumbnail_size)
    except images.InvalidImage as exc:
        raise MembershipError(str(exc)) from exc
    try:
        faces = engine.detect_and_embed(data)
    except ImageUnreadable as exc:
        raise MembershipError(str(exc)) from exc
    except FaceEngineError as exc:
        raise MembershipError(str(exc), 503) from exc
    if not faces:
        raise MembershipError("No face found. Face the camera in good light and try again.")
    faces = sorted(faces, key=lambda f: f.bbox.x2 - f.bbox.x1, reverse=True)
    # Someone small in the background is fine; two similarly sized faces is ambiguous.
    if len(faces) > 1 and (faces[1].bbox.x2 - faces[1].bbox.x1) > 0.6 * (faces[0].bbox.x2 - faces[0].bbox.x1):
        raise MembershipError("More than one face found. Make sure only you are in the picture.")
    face = faces[0]
    face_px = (face.bbox.x2 - face.bbox.x1) * processed.width
    if face_px < settings.min_selfie_face_px:
        raise MembershipError("Your face is too small in the picture. Move closer to the camera.")
    db.add(MemberFace(member_id=member.id, embedding=face.embedding, det_score=face.det_score, model_version=engine.model_version))
    audit_service.record(db, "selfie.registered", user_id=user.id, trip_id=member.trip_id)
    db.commit()
    return selfie_count(db, member.id)
