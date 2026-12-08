import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.database.session import get_db

logger = logging.getLogger(__name__)
router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    status: str  # "ok" or "degraded"
    api: str
    database: str  # "ok" or "unavailable"
    postgres_version: str | None = None
    checked_at: datetime


@router.get("/health", response_model=HealthResponse)
def health(db: Session = Depends(get_db)) -> HealthResponse:
    """Reports whether the API is up and whether it can reach PostgreSQL."""
    database = "ok"
    version: str | None = None
    try:
        raw = db.execute(text("SELECT version()")).scalar_one()
        version = str(raw).split(" on ")[0]  # e.g. "PostgreSQL 18.6"
    except SQLAlchemyError:
        # Log the type only: error text can contain connection details.
        logger.exception("Database health check failed")
        database = "unavailable"

    return HealthResponse(
        status="ok" if database == "ok" else "degraded",
        api="ok",
        database=database,
        postgres_version=version,
        checked_at=datetime.now(timezone.utc),
    )
