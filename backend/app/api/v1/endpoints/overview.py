from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.dependencies import get_database, require_admin
from app.schemas.overview import AdminOverview
from app.services.overview import get_overview

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/overview", response_model=AdminOverview)
async def overview(
    database: Annotated[object, Depends(get_database)],
    _admin: Annotated[dict, Depends(require_admin)],
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    threshold: int = Query(default=5, ge=0, le=1000),
) -> AdminOverview:
    return AdminOverview.model_validate(await get_overview(database, page, page_size, threshold))
