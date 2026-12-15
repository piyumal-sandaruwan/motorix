"""Copy and verify images before updating references. Retain all originals."""

import asyncio
import json
from pathlib import Path
from urllib.parse import urlparse

from pymongo import AsyncMongoClient

from app.core.config import settings
from app.services.storage import ImageKind, StorageUnavailable, SupabaseStorage

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "frontend/public/images"
GENERATED = ROOT / "frontend/src/data/storageImages.ts"


def legacy_path(value: str) -> str:
    parsed = urlparse(value)
    if parsed.netloc and parsed.hostname not in {"localhost", "127.0.0.1", "127.0.0.2"}:
        return value
    path = parsed.path
    if path.startswith(settings.api_v1_prefix + "/catalog-images/"):
        return path.removeprefix(settings.api_v1_prefix)
    return path


async def migrate() -> None:
    storage = SupabaseStorage(settings)
    client = AsyncMongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=10000)
    database = client[settings.mongodb_database]
    assets: dict[str, str] = {}
    products: dict[str, str] = {}
    cached: dict[tuple[str, str], str] = {}
    uploaded = 0
    updated = 0

    async def resolve(source: str, kind: ImageKind) -> str:
        nonlocal uploaded
        path = legacy_path(source)
        if not path.startswith(("/images/", "/catalog-images/")):
            return source
        key = (kind, path)
        if key in cached:
            return cached[key]
        if path.startswith("/images/"):
            file = PUBLIC / path.removeprefix("/images/")
            if file.resolve().parent != PUBLIC.resolve() or not file.is_file():
                raise StorageUnavailable("A referenced local image is missing.")
            content = file.read_bytes()
            extension = file.suffix.removeprefix(".")
        else:
            document = await database.catalog_images.find_one({"_id": path.rsplit("/", 1)[-1]})
            if not document or not document.get("content"):
                raise StorageUnavailable("A referenced MongoDB image is missing.")
            content = bytes(document["content"])
            extension = "webp"
        url = await storage.upload(content, kind, extension)
        cached[key] = url
        uploaded += 1
        if path.startswith("/images/"):
            (assets if kind == "asset" else products)[path] = url
        return url

    try:
        # Finish all uploads before changing database records.
        for file in sorted(PUBLIC.iterdir()):
            if file.suffix.lower() in {".webp", ".png", ".jpg", ".jpeg"}:
                await resolve("/images/" + file.name, "asset")
        product_changes = []
        async for document in database.products.find({}):
            old = document.get("images", [])
            new = [await resolve(value, "product") for value in old]
            if new != old:
                product_changes.append((document["_id"], old, new))
        category_changes = []
        async for document in database.categories.find({}):
            old = document.get("image")
            if old:
                new = await resolve(old, "asset")
                if new != old:
                    category_changes.append((document["_id"], old, new))
        # Preserve even unattached uploads in Supabase.
        async for document in database.catalog_images.find({}):
            await resolve("/catalog-images/" + document["_id"], "product")
        for identity, old, new in product_changes:
            result = await database.products.update_one(
                {"_id": identity, "images": old},
                {"$set": {"images": new}},
            )
            if result.matched_count != 1:
                raise StorageUnavailable("A product changed during migration. Run again.")
            updated += 1
        for identity, old, new in category_changes:
            result = await database.categories.update_one(
                {"_id": identity, "image": old},
                {"$set": {"image": new}},
            )
            if result.matched_count != 1:
                raise StorageUnavailable("A category changed during migration. Run again.")
            updated += 1
        # Merge earlier mappings so rerunning after migration preserves product mappings.
        previous = {}
        if GENERATED.exists():
            text = GENERATED.read_text()
            previous = json.loads(text.removeprefix("export default ").rstrip().removesuffix(";"))
        mapping = {
            "assets": {**previous.get("assets", {}), **assets},
            "products": {**previous.get("products", {}), **products},
        }
        GENERATED.write_text("export default " + json.dumps(mapping, indent=2) + ";\n")
        hero = mapping["assets"].get("/images/hero.webp")
        if hero:
            (GENERATED.parent / "storageImages.css").write_text(
                ":root { --motorix-hero-image: url(" + json.dumps(hero) + "); }\n",
            )
        print(f"Migration verified: {uploaded} images copied, {updated} catalogue records updated.")
        print("Original files and MongoDB image records retained.")
    finally:
        await client.close()


if __name__ == "__main__":
    try:
        asyncio.run(migrate())
    except StorageUnavailable as exc:
        print("Migration stopped:", str(exc))
        raise SystemExit(1) from None
    except Exception:
        print("Migration stopped. Check storage credentials, buckets and database connectivity.")
        raise SystemExit(1) from None
