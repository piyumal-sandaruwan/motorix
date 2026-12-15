from io import BytesIO
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.api.v1.endpoints.catalog import router
from app.core.dependencies import get_database, require_admin


def test_catalog_images() -> None:
    app = FastAPI()
    app.include_router(router)
    images = AsyncMock()
    app.dependency_overrides[get_database] = lambda: SimpleNamespace(catalog_images=images)
    with TestClient(app) as client:
        assert client.post("/admin/images", content=b"invalid").status_code == 401
        app.dependency_overrides[require_admin] = lambda: {"role": "admin"}
        assert client.post("/admin/images", content=b"invalid").status_code == 422
        assert client.post("/admin/images", content=b"x" * 5242881).status_code == 413
        images.update_one.assert_not_called()
        stream = BytesIO()
        Image.new("RGB", (2400, 1200), "red").save(stream, "PNG")
        upload = client.post("/admin/images", content=stream.getvalue())
        assert upload.status_code == 201
        query, change = images.update_one.await_args.args
        images.find_one.return_value = change["$setOnInsert"]
        photo = client.get(upload.json()["path"])
        images.find_one.assert_awaited_once_with(query)
        assert photo.headers["content-type"] == "image/webp"
        assert Image.open(BytesIO(photo.content)).size == (1600, 800)
