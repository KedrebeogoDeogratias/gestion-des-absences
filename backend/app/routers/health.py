from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import APP_VERSION
from app.db.session import get_db
from app.schemas.health import HealthResponse

router = APIRouter(tags=["santé"])


@router.get("/health", response_model=HealthResponse)
def health(db: Session = Depends(get_db)) -> HealthResponse:
    """Public route used by deployment checks and uptime monitoring."""
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données indisponible",
        ) from exc

    return HealthResponse(status="ok", version=APP_VERSION)
