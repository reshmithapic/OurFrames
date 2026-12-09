import uuid

from fastapi import APIRouter, BackgroundTasks, Body, Depends, File, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.ai.face_engine import FaceEngine
from app.api.ai_deps import get_face_engine, get_session_factory
from app.api.deps import TripAccess, get_current_user, get_trip_access, read_existing_user, require_organizer
from app.core.config import get_settings
from app.core.limiter import limiter
from app.database.session import get_db
from app.models.trip import Trip
from app.models.user import User
from app.schemas.membership import (
    InvitationCreate,
    ConsentIn,
    FaceStatus,
    InvitationCreated,
    InvitationOut,
    InvitationPreview,
    JoinResult,
    SelfieResult,
)
from app.services import matching_service
from app.services import membership_service as svc
from app.utils import images

router = APIRouter(tags=["membership"])


def _match_member(session_factory, member_id: uuid.UUID) -> None:
    with session_factory() as db:
        matching_service.match_member(db, member_id)


def _invalid_link() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "This invitation link is invalid or has expired")


# ---- organizer: manage invitations -------------------------------------------------------------

@router.post("/trips/{trip_id}/invitations", response_model=InvitationCreated, status_code=status.HTTP_201_CREATED)
@limiter.limit("30/minute")
def create_invitation(
    request: Request,
    access: TripAccess = Depends(require_organizer),
    data: InvitationCreate | None = Body(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return svc.create_invitation(db, user, access.trip, data.days if data else None)


@router.get("/trips/{trip_id}/invitations", response_model=list[InvitationOut])
def list_invitations(access: TripAccess = Depends(require_organizer), db: Session = Depends(get_db)):
    return svc.list_invitations(db, access.trip.id)


@router.delete("/trips/{trip_id}/invitations/{invitation_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_invitation(
    invitation_id: uuid.UUID,
    access: TripAccess = Depends(require_organizer),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    if not svc.revoke_invitation(db, user, access.trip.id, invitation_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invitation not found")


# ---- invitee: preview and join -----------------------------------------------------------------

@router.get("/invitations/{token}", response_model=InvitationPreview)
@limiter.limit("30/minute")
def preview_invitation(request: Request, token: str, db: Session = Depends(get_db)):
    """Public. Reveals only the trip title and organizer name."""
    inv = svc.find_valid_invitation(db, token)
    if inv is None:
        raise _invalid_link()
    trip = db.get(Trip, inv.trip_id)
    already = False
    user = read_existing_user(request, db)
    if user is not None:
        already = svc.is_member(db, inv.trip_id, user.id)
    return InvitationPreview(trip_title=trip.title, organizer_name=db.get(User, trip.organizer_id).name, already_member=already)


@router.post("/invitations/{token}/accept", response_model=JoinResult)
@limiter.limit("20/minute")
def accept_invitation(request: Request, token: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    inv = svc.find_valid_invitation(db, token)
    if inv is None:
        raise _invalid_link()
    if user.phone_verified_at is None and not svc.is_member(db, inv.trip_id, user.id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Verify your phone number to join")
    already = svc.accept_invitation(db, user, inv)
    return JoinResult(trip_id=inv.trip_id, already_member=already)


# ---- member: consent and selfies (everyone in the trip, including the organizer) ----------------

@router.get("/trips/{trip_id}/me/face", response_model=FaceStatus)
def my_face_status(access: TripAccess = Depends(get_trip_access), db: Session = Depends(get_db)):
    return svc.face_status(db, access.member)


@router.post("/trips/{trip_id}/me/consent", response_model=FaceStatus)
def give_consent(
    data: ConsentIn,
    access: TripAccess = Depends(get_trip_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        svc.grant_consent(db, user, access.member, data.version)
    except svc.MembershipError as exc:
        raise HTTPException(exc.status_code, str(exc))
    return svc.face_status(db, access.member)


@router.delete("/trips/{trip_id}/me/consent", response_model=FaceStatus)
def withdraw_consent(
    access: TripAccess = Depends(get_trip_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    svc.withdraw_consent(db, user, access.member)
    return svc.face_status(db, access.member)


@router.post("/trips/{trip_id}/me/selfies", response_model=SelfieResult, status_code=status.HTTP_201_CREATED)
@limiter.limit("30/minute")
def register_selfie(
    request: Request,
    background: BackgroundTasks,
    file: UploadFile = File(...),
    access: TripAccess = Depends(get_trip_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    engine: FaceEngine = Depends(get_face_engine),
    session_factory=Depends(get_session_factory),
):
    try:
        data = images.read_limited(file.file, get_settings().max_upload_bytes)
        count = svc.register_selfie(db, engine, user, access.member, data)
    except images.InvalidImage as exc:
        raise HTTPException(422, str(exc))
    except svc.MembershipError as exc:
        raise HTTPException(exc.status_code, str(exc))
    background.add_task(_match_member, session_factory, access.member.id)  # find them in the existing photos
    return SelfieResult(selfie_count=count)


@router.delete("/trips/{trip_id}/me/selfies", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_selfies(
    access: TripAccess = Depends(get_trip_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    svc.delete_selfies(db, user, access.member)
