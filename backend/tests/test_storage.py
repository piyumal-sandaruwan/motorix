import httpx
import pytest
from pydantic import SecretStr

from app.core.config import Settings
from app.services.storage import StorageUnavailable, SupabaseStorage


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "kind,bucket", [("product", "product-images"), ("asset", "website-assets")]
)
@pytest.mark.parametrize("upload_status", [201, 400, 409])
async def test_verified_upload(kind, bucket, upload_status):
    content = b"example-image-bytes"
    requests = []

    def respond(request):
        requests.append(request)
        if request.method == "POST":
            assert request.headers["apikey"] == "sb_secret_mock"
            assert request.headers["x-upsert"] == "false"
            assert request.content == content
            return httpx.Response(upload_status)
        assert "apikey" not in request.headers
        return httpx.Response(200, content=content)

    config = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_secret_key=SecretStr("sb_secret_mock"),
    )
    storage = SupabaseStorage(config, httpx.MockTransport(respond))
    result = await storage.upload(content, kind)
    assert f"/object/public/{bucket}/images/" in result
    assert len(requests) == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("status,download", [(403, b"secret"), (201, b"wrong-bytes")])
async def test_failure_does_not_return_unverified_url(status, download):
    config = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_secret_key=SecretStr("sb_secret_mock"),
    )
    storage = SupabaseStorage(
        config,
        httpx.MockTransport(
            lambda request: httpx.Response(
                status if request.method == "POST" else 200, content=download
            ),
        ),
    )
    with pytest.raises(StorageUnavailable):
        await storage.upload(b"image", "product")


@pytest.mark.asyncio
async def test_missing_config():
    with pytest.raises(StorageUnavailable):
        await SupabaseStorage(Settings(_env_file=None)).upload(b"image", "product")
