from fastapi import APIRouter, Request, Response

router = APIRouter()


@router.get("/health", responses={503: {"description": "Gemini client unavailable"}})
async def health(request: Request, response: Response) -> dict[str, str]:
    """Local readiness only. This endpoint never calls Google."""
    if not request.app.state.gemini.ready:
        response.status_code = 503
        return {"status": "unavailable"}
    return {"status": "ok"}
