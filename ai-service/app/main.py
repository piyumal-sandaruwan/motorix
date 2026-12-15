import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.endpoints import chat, health
from app.core.config import Settings, load_settings
from app.core.logging import configure_logging
from app.schemas.chat import ChatError
from app.services.catalogue import CatalogueUnavailable
from app.services.gemini_service import ChatFailure, GeminiService

logger = logging.getLogger(__name__)
MESSAGES = {
    422: "Check your message and chat history. Messages must contain 1 to 2000 characters.",
    429: "Chat request limit reached. Please try again later.",
    502: "We couldn't generate a reply. Please try again.",
    503: "Motorix chat is temporarily unavailable.",
    504: "The assistant took too long to respond. Please try again.",
}


def error_response(status: int) -> JSONResponse:
    return JSONResponse(status_code=status, content=ChatError(detail=MESSAGES[status]).model_dump())


def create_app(settings: Settings | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        configure_logging()
        service = GeminiService(settings if settings is not None else load_settings())
        application.state.gemini = service
        try:
            yield
        finally:
            await service.close()

    application = FastAPI(title="Motorix AI", version="1.0.0", lifespan=lifespan)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[
            f"http://{host}:{port}" for host in ("localhost", "127.0.0.1") for port in (5173, 4173)
        ],
        allow_methods=["POST"],
        allow_headers=["Content-Type"],
    )
    application.include_router(health.router)
    application.include_router(chat.router)

    @application.exception_handler(CatalogueUnavailable)
    async def catalogue_error(_request: Request, _exc: CatalogueUnavailable) -> JSONResponse:
        logger.warning("Commerce catalogue unavailable")
        return JSONResponse(
            status_code=503,
            content={
                "success": False,
                "code": "catalogue_unavailable",
                "detail": "I couldn't check live products, prices or stock. Please try again.",
            },
        )

    @application.exception_handler(ChatFailure)
    async def provider_error(_request: Request, exc: ChatFailure) -> JSONResponse:
        logger.warning("Chat unavailable (HTTP %d)", exc.status)
        return error_response(exc.status)

    @application.exception_handler(RequestValidationError)
    async def invalid_request(_request: Request, _exc: RequestValidationError) -> JSONResponse:
        return error_response(422)

    return application


app = create_app()
