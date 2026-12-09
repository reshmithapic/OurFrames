import hmac
import json
import urllib.request
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, read_existing_user
from app.core.config import get_settings
from app.core.limiter import limiter
from app.database.session import get_db
from app.models.user import User
from app.core.security import create_session_token
from app.schemas.auth import LoginRequest, OtpVerify, ProfileUpdate, RegisterRequest, UserOut
from app.services import auth_service

router = APIRouter(tags=["auth"])


def _set_session_cookie(response: Response, user: User) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=create_session_token(user.id),
        max_age=settings.session_hours * 3600,
        httponly=True,  # not readable from JavaScript
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )


@router.post("/auth/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
def register(request: Request, data: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    """Organizer account. A browser that is already a guest keeps what it joined."""
    try:
        user = auth_service.register_user(db, data, read_existing_user(request, db))
    except auth_service.EmailAlreadyRegistered:
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    _set_session_cookie(response, user)
    return user


@router.post("/auth/login", response_model=UserOut)
@limiter.limit("10/minute")
def login(request: Request, data: LoginRequest, response: Response, db: Session = Depends(get_db)):
    try:
        user = auth_service.authenticate(db, data)
    except auth_service.InvalidCredentials:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    _set_session_cookie(response, user)
    return user


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> None:
    response.delete_cookie(get_settings().session_cookie_name, path="/")


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    """The current (guest) user. There is no sign-up or login."""
    return user


@router.put("/auth/me", response_model=UserOut)
def update_me(data: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Name, email and phone of the person. Changing the phone number clears its verification."""
    if data.name is not None:
        user.name = data.name
    if data.email is not None:
        user.contact_email = data.email
    if data.phone is not None and data.phone != user.phone:
        user.phone = data.phone
        user.phone_verified_at = None
    db.commit()
    return user


@router.post("/auth/otp/send", status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("10/minute")
def send_otp(request: Request, user: User = Depends(get_current_user)) -> dict[str, bool]:
    """No SMS provider yet: the code is a fixed value (STATIC_OTP, default 123456), so nothing is sent."""
    if not user.phone:
        raise HTTPException(422, "Enter your phone number first")
    return {"sent": True}


@router.post("/auth/otp/verify", response_model=UserOut)
@limiter.limit("20/minute")
def verify_otp(request: Request, data: OtpVerify, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user.phone:
        raise HTTPException(422, "Enter your phone number first")
    if not hmac.compare_digest(data.code.strip(), get_settings().static_otp):
        raise HTTPException(422, "Incorrect code. Please try again.")
    user.phone_verified_at = datetime.now(timezone.utc)
    db.commit()
    return user


@router.get("/public-url")
def public_url() -> dict[str, str | None]:
    """The public https address of this site when it is shared through a Cloudflare quick tunnel, else null."""
    try:
        with urllib.request.urlopen(get_settings().tunnel_metrics_url, timeout=1.5) as response:  # noqa: S310 - fixed local URL
            hostname = json.load(response).get("hostname")
    except Exception:  # noqa: BLE001 - no tunnel running is a normal state
        return {"url": None}
    return {"url": f"https://{hostname}" if hostname else None}
