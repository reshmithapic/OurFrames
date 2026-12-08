from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.ai_deps import get_session_factory
from app.api.deps import TripAccess, get_current_user, get_trip_access, require_scanned_organizer
from app.core.limiter import limiter
from app.database.session import get_db
from app.models.user import User
from app.services import audit_service, zip_service

router = APIRouter(tags=["downloads"])


def _zip_response(db: Session, user: User, access: TripAccess, entries, label: str, scope: str, session_factory):
    if not entries:
        raise HTTPException(404, "There are no photos to download")
    audit_service.record(db, "photos.zip_downloaded", user_id=user.id, trip_id=access.trip.id, detail={"count": len(entries), "scope": scope})
    db.commit()
    filename = zip_service.archive_filename(access.trip.title, label)
    return StreamingResponse(
        zip_service.stream_zip(session_factory, entries),
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "X-Photo-Count": str(len(entries)),
        },
    )


@router.get("/trips/{trip_id}/me/photos/download")
@limiter.limit("10/minute")
def download_my_photos(
    request: Request,
    scope: str = Query("all", pattern="^(all|favourites)$"),
    access: TripAccess = Depends(get_trip_access),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    session_factory=Depends(get_session_factory),
):
    """ZIP of the photos matched to me (confirmed only), or only my favourites among them."""
    entries = zip_service.my_entries(db, access.trip.id, access.member.id, scope == "favourites")
    return _zip_response(db, user, access, entries, "my-favourites" if scope == "favourites" else "my-photos", f"mine:{scope}", session_factory)


@router.get("/trips/{trip_id}/photos/download")
@limiter.limit("10/minute")
def download_album(
    request: Request,
    scope: str = Query("all", pattern="^(all|favourites)$"),
    access: TripAccess = Depends(require_scanned_organizer),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    session_factory=Depends(get_session_factory),
):
    """Organizer only (after their own face scan): the whole album, or only the organizer's favourites."""
    entries = zip_service.album_entries(db, access.trip.id, access.member.id, scope == "favourites")
    return _zip_response(db, user, access, entries, "album-favourites" if scope == "favourites" else "album", f"album:{scope}", session_factory)
