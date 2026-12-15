from io import BytesIO
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app.api.v1.endpoints.catalog import router
from app.core.dependencies import get_database, require_admin
from app.services.storage import StorageUnavailable, get_storage


def test_catalog_images() -> None:
    app = FastAPI()
    app.include_router(router)
    images = AsyncMock()
    storage = AsyncMock()
    storage.upload.return_value = "https://storage.test/product-images/image.webp"
    app.dependency_overrides[get_storage] = lambda: storage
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
        content, kind = storage.upload.await_args.args
        assert kind == "product"
        assert upload.json()["path"] == storage.upload.return_value
        assert Image.open(BytesIO(content)).size == (1600, 800)
        images.update_one.assert_not_awaited()
        assert client.post("/admin/images?kind=asset", content=stream.getvalue()).status_code == 201
        assert storage.upload.await_args.args[1] == "asset"
        storage.upload.side_effect = StorageUnavailable("internal")
        failure = client.post("/admin/images", content=stream.getvalue())
        assert failure.status_code == 503
        assert "internal" not in failure.text
        images.find_one.return_value = {"content": content}
        photo = client.get("/catalog-images/old-image")
        assert photo.headers["content-type"] == "image/webp"
        assert Image.open(BytesIO(photo.content)).size == (1600, 800)
