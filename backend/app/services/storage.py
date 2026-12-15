"""Supabase Storage access using server credentials and content-addressed object names."""

from hashlib import sha256
from typing import Literal
from urllib.parse import quote

import httpx

from app.core.config import Settings, settings

ImageKind = Literal["product", "asset"]


class StorageUnavailable(Exception):
    pass


class SupabaseStorage:
    def __init__(self, config: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self.config = config
        self.transport = transport

    async def upload(self, content: bytes, kind: ImageKind, extension: str = "webp") -> str:
        config = self.config
        if not config.supabase_url or not config.supabase_secret_key:
            raise StorageUnavailable("Storage is not configured.")
        bucket = (
            config.supabase_product_bucket if kind == "product" else config.supabase_asset_bucket
        )
        digest = sha256(content).hexdigest()
        path = f"{quote(bucket, safe='')}/images/{digest}.{extension}"
        base = str(config.supabase_url).rstrip("/") + "/storage/v1"
        public_url = base + "/object/public/" + path
        secret = config.supabase_secret_key.get_secret_value()
        headers = {"apikey": secret}
        if not secret.startswith("sb_secret_"):
            headers["Authorization"] = "Bearer " + secret
        try:
            async with httpx.AsyncClient(
                timeout=30,
                trust_env=False,
                transport=self.transport,
            ) as client:
                result = await client.post(
                    base + "/object/" + path,
                    content=content,
                    headers={
                        **headers,
                        "Content-Type": "image/" + extension,
                        "Cache-Control": "public, max-age=31536000",
                        "x-upsert": "false",
                    },
                )
                # An existing content-addressed object is safe to reuse only after verification.
                if result.status_code not in (200, 201, 400, 409):
                    raise StorageUnavailable("Storage upload failed.")
                public = await client.get(public_url)
                if public.status_code != 200 or sha256(public.content).hexdigest() != digest:
                    raise StorageUnavailable("Public image verification failed.")
        except httpx.HTTPError:
            raise StorageUnavailable("Storage is temporarily unavailable.") from None
        return public_url


def get_storage() -> SupabaseStorage:
    return SupabaseStorage(settings)
