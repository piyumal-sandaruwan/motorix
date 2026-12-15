from fastapi import APIRouter, Depends, HTTPException

from app.core.dependencies import get_database

router = APIRouter(tags=["Health"])


@router.get("/health/live")
async def liveness() -> dict[str, str]:
    return {"status": "alive"}


@router.get("/health/ready")
async def readiness(database=Depends(get_database)) -> dict[str, str]:
    try:
        await database.command("ping")
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Database is unavailable.") from exc
    return {"status": "ready", "database": "connected"}
