import uuid

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


def record(
    db: Session,
    action: str,
    user_id: uuid.UUID | None = None,
    trip_id: uuid.UUID | None = None,
    detail: dict | None = None,
) -> None:
    """Adds an audit entry to the current transaction (committed by the caller)."""
    db.add(AuditLog(action=action, user_id=user_id, trip_id=trip_id, detail=detail))
