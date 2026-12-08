from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest
from app.services import audit_service


class EmailAlreadyRegistered(Exception):
    pass


class InvalidCredentials(Exception):
    pass


def register_user(db: Session, data: RegisterRequest) -> User:
    existing = db.scalar(select(User.id).where(User.email == data.email))
    if existing is not None:
        raise EmailAlreadyRegistered
    user = User(name=data.name, email=data.email, password_hash=hash_password(data.password))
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
