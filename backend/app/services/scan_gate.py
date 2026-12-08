"""The album stays locked for a member (the organizer included) until they have scanned their own face.

A scan is valid when the member has given consent for the current notice and has at least one face template."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.member_face import MemberFace
from app.models.trip_member import TripMember

SCAN_REQUIRED_MESSAGE = "Scan your face first to unlock the album"
_CONSENT_VERSION = "1.0"  # keep in step with membership_service.CONSENT_VERSION (checked by a test)


def has_active_scan(db: Session, member: TripMember) -> bool:
    if member.consent_status != "granted" or member.consent_version != _CONSENT_VERSION:
        return False
    return db.scalar(select(MemberFace.id).where(MemberFace.member_id == member.id).limit(1)) is not None


def album_unlocked(db: Session, member: TripMember) -> bool:
    """False only when the policy is on and the member has not scanned."""
    return (not get_settings().require_scan_for_album) or has_active_scan(db, member)
