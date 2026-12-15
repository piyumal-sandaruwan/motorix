from io import BytesIO
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from PIL import Image, ImageOps
from starlette.concurrency import run_in_threadpool

from app.core.dependencies import get_database, require_admin
from app.services.storage import ImageKind, StorageUnavailable, SupabaseStorage, get_storage

router = APIRouter()
MAX_BYTES = 5 * 1024 * 1024


def encode_image(data: bytearray) -> bytes:
    try:
        with Image.open(BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
            if image.width * image.height > 20_000_000:
                raise HTTPException(413, "Images must be 20 megapixels or smaller.")
            image.thumbnail((1600, 1600))
            output = BytesIO()
            ImageOps.exif_transpose(image).convert("RGBA").save(output, "WEBP", quality=88)
            return output.getvalue()
    except (Image.DecompressionBombError, OSError, ValueError, SyntaxError) as exc:
        raise HTTPException(422, "Choose a valid JPEG, PNG or WebP image.") from exc


@router.post("/admin/images", status_code=201)
async def upload_image(
    request: Request,
    storage: Annotated[SupabaseStorage, Depends(get_storage)],
    _admin: Annotated[dict, Depends(require_admin)],
    kind: Annotated[ImageKind, Query()] = "product",
):
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Images must be 5 MB or smaller.")
        data.extend(chunk)
    content = await run_in_threadpool(encode_image, data)
    try:
        return {"path": await storage.upload(content, kind)}
    except StorageUnavailable:
        raise HTTPException(503, "Image storage is unavailable. Please try again.") from None


@router.get("/catalog-images/{digest}")
async def get_image(digest: str, database: Annotated[object, Depends(get_database)]):
    document = await database.catalog_images.find_one({"_id": digest})
    if not document:
        raise HTTPException(404, "Image not found.")
    return Response(
        document["content"],
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
