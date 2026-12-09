from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import GUEST_PASSWORD_HASH, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest
from app.services import audit_service


class EmailAlreadyRegistered(Exception):
    pass


class InvalidCredentials(Exception):
    pass


def register_user(db: Session, data: RegisterRequest, guest: User | None = None) -> User:
    """Creates an account. When the browser is already a guest, that guest is upgraded in place, so
    anything it joined earlier is kept."""
    existing = db.scalar(select(User.id).where(User.email == data.email))
    if existing is not None:
        raise EmailAlreadyRegistered
    if guest is not None and guest.password_hash == GUEST_PASSWORD_HASH:
        user = guest
        user.name, user.email, user.contact_email = data.name, data.email, data.email
        user.password_hash = hash_password(data.password)
    else:
        user = User(name=data.name, email=data.email, contact_email=data.email, password_hash=hash_password(data.password))
        db.add(user)
    try:
        db.flush()  # the unique index also guards against a concurrent duplicate
    except IntegrityError as exc:
        db.rollback()
        raise EmailAlreadyRegistered from exc
    audit_service.record(db, "user.registered", user_id=user.id)
    db.commit()
    return user


def authenticate(db: Session, data: LoginRequest) -> User:
    user = db.scalar(select(User).where(User.email == data.email))
    ok = verify_password(data.password, user.password_hash if user else None)
    if not user or not ok:
        # Same error for unknown email and wrong password: no account enumeration.
        raise InvalidCredentials
    audit_service.record(db, "user.login", user_id=user.id)
    db.commit()
    return user
