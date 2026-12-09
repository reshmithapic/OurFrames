from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import TripAccess, get_current_user, get_trip_access, require_account, require_organizer
from app.database.session import get_db
from app.models.user import User
from app.schemas.trip import DashboardStats, TripCreate, TripDetail, TripOut, TripUpdate
from app.services import trip_service

router = APIRouter(tags=["trips"])


@router.get("/dashboard", response_model=DashboardStats)
def dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    trips, participants = trip_service.dashboard(db, user)
    today = date.today()
    return DashboardStats(
        total_trips=len(trips),
        active_trips=sum(1 for t in trips if trip_service.is_active(t, today)),
        total_photos=sum(t.photo_count for t in trips),
        total_participants=participants,
        recent_trips=trips[:5],
    )


@router.post("/trips", response_model=TripOut, status_code=status.HTTP_201_CREATED)
def create_trip(data: TripCreate, user: User = Depends(require_account), db: Session = Depends(get_db)):
    return trip_service.create_trip(db, user, data)


@router.get("/trips", response_model=list[TripOut])
def list_trips(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return trip_service.list_trips(db, user)


@router.get("/trips/{trip_id}", response_model=TripDetail)
def get_trip(access: TripAccess = Depends(get_trip_access), db: Session = Depends(get_db)):
    return trip_service.trip_detail(db, access.trip, access.member)


@router.put("/trips/{trip_id}", response_model=TripDetail)
def update_trip(data: TripUpdate, access: TripAccess = Depends(require_organizer), db: Session = Depends(get_db)):
    try:
        trip = trip_service.update_trip(db, access.trip, data)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    return trip_service.trip_detail(db, trip, access.member)


@router.delete("/trips/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trip(
    access: TripAccess = Depends(require_organizer),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    trip_service.delete_trip(db, user, access.trip)
