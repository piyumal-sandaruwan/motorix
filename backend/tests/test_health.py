from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.endpoints.health import router


def test_liveness_endpoint() -> None:
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")

    with TestClient(app) as client:
        response = client.get("/api/v1/health/live")

    assert response.status_code == 200
    assert response.json() == {"status": "alive"}
