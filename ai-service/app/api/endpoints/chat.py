from fastapi import APIRouter, Request

from app.schemas.chat import ChatError, ChatRequest, ChatResponse
from app.services.gemini_service import GeminiService

router = APIRouter()


@router.post(
    "/api/v1/chat",
    response_model_exclude_none=True,
    responses={code: {"model": ChatError} for code in (422, 429, 502, 503, 504)},
)
async def chat(payload: ChatRequest, request: Request) -> ChatResponse:
    service: GeminiService = request.app.state.gemini
    return await service.reply(payload.message, payload.history)
