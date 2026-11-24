from fastapi import APIRouter

from app.schemas.health import HealthResponse

router = APIRouter(tags=["santé"])


@router.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Public route used by the deployment check and UptimeRobot."""
    return HealthResponse(status="ok")
