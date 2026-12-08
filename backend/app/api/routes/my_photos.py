import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import TripAccess, get_trip_access
from app.database.session import get_db
from app.models.photo import Photo
from app.models.photo_match import PhotoMatch
from app.schemas.my_photos import DecisionIn, MyPhotoOut, MyPhotoPage
from app.models.favourite import Favourite
from app.services import favourite_service, matching_service
from app.services.photo_service import to_photo_out

router = APIRouter(tags=["my-photos"])


@router.get("/trips/{trip_id}/me/photos", response_model=MyPhotoPage)
def my_photos(
    match_status: Literal["confirmed", "uncertain"] = Query("confirmed", alias="status"),
    favourites: bool = Query(False, description="Only my favourites"),
    limit: int = Query(48, ge=1, le=100),
    offset: int = Query(0, ge=0),
    access: TripAccess = Depends(get_trip_access),
    db: Session = Depends(get_db),
):
    """The photos matched to the current member (the organizer too: their own matches, not the album)."""
    mine = PhotoMatch.member_id == access.member.id
    counts = {
        s: n
        for s, n in db.execute(
            select(PhotoMatch.status, func.count(PhotoMatch.id)).where(mine, PhotoMatch.status != "rejected").group_by(PhotoMatch.status)
        )
    }
    query = (
        select(Photo)
        .join(PhotoMatch, PhotoMatch.photo_id == Photo.id)
        .where(mine, PhotoMatch.status == match_status, Photo.trip_id == access.trip.id)
    )
    fav_join = (Favourite.photo_id == Photo.id) & (Favourite.member_id == access.member.id)
    if favourites:
        query = query.join(Favourite, fav_join)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.scalars(query.order_by(Photo.created_at.desc(), Photo.id).limit(limit).offset(offset)).all()
    favs = favourite_service.favourite_ids(db, access.member.id, [p.id for p in rows])
    fav_count = db.scalar(
        select(func.count(Favourite.id))
        .join(PhotoMatch, (PhotoMatch.photo_id == Favourite.photo_id) & (PhotoMatch.member_id == Favourite.member_id))
        .where(Favourite.member_id == access.member.id, PhotoMatch.status == "confirmed")
    ) or 0
    items = []
    for photo in rows:
        out = to_photo_out(photo, photo.id in favs)
        out.processing_error = None  # internal detail, organizer-only
        items.append(MyPhotoOut(photo=out, match_status=match_status))
    return MyPhotoPage(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
        counts={"confirmed": counts.get("confirmed", 0), "uncertain": counts.get("uncertain", 0), "favourites": fav_count},
    )


@router.put("/trips/{trip_id}/me/photos/{photo_id}/decision", status_code=status.HTTP_204_NO_CONTENT)
def decide(
    photo_id: uuid.UUID,
    data: DecisionIn,
    access: TripAccess = Depends(get_trip_access),
    db: Session = Depends(get_db),
) -> None:
    """'Yes, that's me' / 'No, that's not me' on one of my own matches. A rejected photo disappears for me."""
    if not matching_service.decide(db, access.member, photo_id, data.decision):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
