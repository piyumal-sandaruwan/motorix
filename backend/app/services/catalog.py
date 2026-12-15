import re
from datetime import UTC, datetime

from bson import ObjectId
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError

from app.core.object_id import parse_object_id
from app.schemas.catalog import ProductCreate, ProductUpdate


def product_output(document: dict) -> dict:
    return {
        "id": str(document["_id"]),
        "name": document["name"],
        "slug": document["slug"],
        "sku": document["sku"],
        "part_number": document["part_number"],
        "description": document["description"],
        "category_slug": document["category_slug"],
        "brand": document["brand"],
        "price_lkr": document["price_lkr"],
        "stock": document["stock"],
        "images": document.get("images", []),
        "fitments": document.get("fitments", []),
        "active": document.get("active", True),
    }


async def list_categories(database) -> list[dict]:
    cursor = database.categories.find({"active": True}).sort("name", 1)
    items = []
    async for item in cursor:
        items.append(
            {
                "id": str(item["_id"]),
                "name": item["name"],
                "slug": item["slug"],
                "description": item.get("description", ""),
                "image": item.get("image"),
            }
        )
    return items


async def list_products(
    database,
    *,
    q: str | None = None,
    category: str | None = None,
    make: str | None = None,
    model: str | None = None,
    year: int | None = None,
    engine: str | None = None,
    chassis_code: str | None = None,
    page: int = 1,
    page_size: int = 12,
    include_inactive: bool = False,
    skus: list[str] | None = None,
) -> dict:
    filters: dict = {} if include_inactive else {"active": True}
    if skus is not None:
        filters["sku"] = {"$in": skus}
    if category:
        filters["category_slug"] = category.lower()
    if q:
        escaped = re.escape(q.strip())
        filters["$or"] = [
            {"name": {"$regex": escaped, "$options": "i"}},
            {"sku": {"$regex": escaped, "$options": "i"}},
            {"part_number": {"$regex": escaped, "$options": "i"}},
            {"brand": {"$regex": escaped, "$options": "i"}},
        ]
    fitment: dict = {}
    if make:
        fitment["make"] = {"$regex": f"^{re.escape(make.strip())}$", "$options": "i"}
    if model:
        fitment["model"] = {"$regex": f"^{re.escape(model.strip())}$", "$options": "i"}
    if year:
        fitment["year"] = year
    if engine:
        fitment["engine"] = {"$regex": f"^{re.escape(engine.strip())}$", "$options": "i"}
    if chassis_code:
        fitment["chassis_code"] = {
            "$regex": f"^{re.escape(chassis_code.strip())}$",
            "$options": "i",
        }
    if fitment:
        filters["fitments"] = {"$elemMatch": fitment}

    total = await database.products.count_documents(filters)
    cursor = (
        database.products.find(filters)
        .sort([("created_at", -1), ("_id", -1)])
        .skip((page - 1) * page_size)
        .limit(page_size)
    )
    items = [product_output(document) async for document in cursor]
    return {
        "items": items,
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": (total + page_size - 1) // page_size,
    }


async def product_suggestions(database, product_id: str) -> dict:
    current = await get_product(database, product_id)
    categories = await list_categories(database)
    # Prioritize other categories with parts for the same vehicle, then fill
    # the strip from the rest of the catalogue when fitment data is sparse.
    matches = [
        {"fitments": {"$elemMatch": {key: v[key] for key in ("make", "model", "year")}}}
        for v in current["fitments"]
    ]
    if matches:
        related = await database.products.distinct(
            "category_slug", {"active": True, "$or": matches}
        )
        categories.sort(key=lambda category: category["slug"] not in related)
    cursor = await database.products.aggregate(
        [
            {"$match": {"active": True, "_id": {"$ne": parse_object_id(product_id)}}},
            {"$sample": {"size": 4}},
        ]
    )
    return {
        "categories": [c for c in categories if c["slug"] != current["category_slug"]],
        "products": [product_output(doc) async for doc in cursor],
    }


async def get_product(database, product_id: str) -> dict:
    document = await database.products.find_one(
        {
            "_id": parse_object_id(product_id),
            "active": True,
        }
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    return product_output(document)


async def create_product(database, payload: ProductCreate) -> dict:
    category = await database.categories.find_one(
        {"slug": payload.category_slug.lower(), "active": True}
    )
    if category is None:
        raise HTTPException(status_code=400, detail="A valid active category is required.")

    now = datetime.now(UTC)
    document = payload.model_dump()
    document["category_slug"] = payload.category_slug.lower()
    document["fitments"] = [fitment.model_dump() for fitment in payload.fitments]
    document.update({"created_at": now, "updated_at": now})
    try:
        result = await database.products.insert_one(document)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="Product slug or SKU already exists.") from exc
    document["_id"] = result.inserted_id
    return product_output(document)


async def update_product(database, product_id: str, payload: ProductUpdate) -> dict:
    object_id = parse_object_id(product_id)
    changes = payload.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No product fields supplied.")
    if "category_slug" in changes and changes["category_slug"] is not None:
        slug = changes["category_slug"].lower()
        category = await database.categories.find_one({"slug": slug, "active": True})
        if category is None:
            raise HTTPException(status_code=400, detail="A valid active category is required.")
        changes["category_slug"] = slug
    if "fitments" in changes and changes["fitments"] is not None:
        changes["fitments"] = [item.model_dump() for item in payload.fitments or []]
    changes["updated_at"] = datetime.now(UTC)
    try:
        result = await database.products.update_one({"_id": object_id}, {"$set": changes})
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="Product unique field already exists.") from exc
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found.")
    return await get_product_admin(database, object_id)


async def get_product_admin(database, object_id: ObjectId) -> dict:
    document = await database.products.find_one({"_id": object_id})
    if document is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    return product_output(document)


async def list_vehicles(database, make: str | None = None) -> list[dict]:
    filters: dict = {"active": True}
    if make:
        filters["make"] = {"$regex": f"^{re.escape(make.strip())}$", "$options": "i"}
    cursor = database.vehicles.find(filters).sort([("make", 1), ("model", 1), ("year", -1)])
    return [
        {
            "id": str(item["_id"]),
            "make": item["make"],
            "model": item["model"],
            "year": item["year"],
            "engine": item.get("engine"),
            "chassis_code": item.get("chassis_code"),
        }
        async for item in cursor
    ]


async def create_category(database, payload) -> dict:

    document = payload.model_dump()
    document.update({"active": True, "created_at": datetime.now(UTC)})
    try:
        result = await database.categories.insert_one(document)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="Category slug already exists.") from exc
    return {
        "id": str(result.inserted_id),
        "name": document["name"],
        "slug": document["slug"],
        "description": document["description"],
        "image": document.get("image"),
    }


async def create_vehicle(database, payload) -> dict:

    document = payload.model_dump()
    document["active"] = True
    try:
        result = await database.vehicles.insert_one(document)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="This vehicle variant already exists.") from exc
    return {
        "id": str(result.inserted_id),
        "make": document["make"],
        "model": document["model"],
        "year": document["year"],
        "engine": document.get("engine"),
        "chassis_code": document.get("chassis_code"),
    }


async def update_catalog_entry(collection, entry_id: str, changes: dict, label: str) -> dict:
    from pymongo import ReturnDocument

    try:
        document = await collection.find_one_and_update(
            {"_id": parse_object_id(entry_id), "active": True},
            {"$set": changes},
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail=f"{label} already exists.") from exc
    if document is None:
        raise HTTPException(status_code=404, detail=f"{label} not found.")
    document["id"] = str(document.pop("_id"))
    document.pop("active", None)
    document.pop("created_at", None)
    return document
