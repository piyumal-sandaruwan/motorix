import hashlib
import json
import re
import secrets
from datetime import UTC, datetime

from bson import ObjectId
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError

from app.core.object_id import parse_object_id

SHIPPING_FEE_LKR = 500


def order_output(document: dict) -> dict:
    return {
        "id": str(document["_id"]),
        "order_number": document["order_number"],
        "status": document["status"],
        "items": document["items"],
        "subtotal_lkr": document["subtotal_lkr"],
        "shipping_lkr": document["shipping_lkr"],
        "total_lkr": document["total_lkr"],
        "shipping_address": document["shipping_address"],
        "created_at": document["created_at"].isoformat(),
    }


async def quote_checkout(database, items: list[dict], session=None) -> dict:
    order_items = []
    subtotal = 0
    for item in items:
        product = await database.products.find_one(
            {"_id": parse_object_id(str(item["product_id"])), "active": True},
            session=session,
        )
        if product is None:
            raise HTTPException(409, "A product in your cart is no longer available.")
        quantity = item["quantity"]
        if product["stock"] < quantity:
            raise HTTPException(409, f"Insufficient stock for {product['name']}.")
        line_total = product["price_lkr"] * quantity
        subtotal += line_total
        order_items.append(
            {
                "product_id": str(product["_id"]),
                "name": product["name"],
                "sku": product["sku"],
                "quantity": quantity,
                "unit_price_lkr": product["price_lkr"],
                "line_total_lkr": line_total,
            }
        )
    if not order_items:
        raise HTTPException(400, "Your cart is empty.")
    return {
        "items": order_items,
        "subtotal_lkr": subtotal,
        "shipping_lkr": SHIPPING_FEE_LKR,
        "total_lkr": subtotal + SHIPPING_FEE_LKR,
    }


async def checkout(
    database,
    mongo_client,
    user_id: ObjectId,
    shipping_address: dict,
    items: list[dict] | None = None,
    expected_total_lkr: int | None = None,
    request_id: str | None = None,
) -> dict:
    fingerprint = hashlib.sha256(
        json.dumps(
            {"items": items, "address": shipping_address, "total": expected_total_lkr},
            sort_keys=True,
        ).encode()
    ).hexdigest()

    def replay(document):
        if document["checkout_fingerprint"] != fingerprint:
            raise HTTPException(409, "This checkout request has already been used.")
        return document

    async with mongo_client.start_session() as session:

        async def create_order(transaction_session):
            if request_id:
                existing = await database.orders.find_one(
                    {"user_id": user_id, "request_id": request_id},
                    session=transaction_session,
                )
                if existing:
                    return replay(existing)
            selected = items
            if selected is None:
                cart = await database.carts.find_one(
                    {"user_id": user_id},
                    session=transaction_session,
                )
                selected = cart.get("items", []) if cart else []
            quote = await quote_checkout(database, selected, transaction_session)
            if expected_total_lkr is not None and quote["total_lkr"] != expected_total_lkr:
                raise HTTPException(409, "Prices have changed. Review your updated total.")
            for item in quote["items"]:
                stock_update = await database.products.update_one(
                    {
                        "_id": parse_object_id(item["product_id"]),
                        "active": True,
                        "stock": {"$gte": item["quantity"]},
                    },
                    {"$inc": {"stock": -item["quantity"]}},
                    session=transaction_session,
                )
                if stock_update.modified_count != 1:
                    raise HTTPException(409, f"Insufficient stock for {item['name']}.")
            now = datetime.now(UTC)
            order_document = {
                **quote,
                "order_number": f"MTR-{now:%Y%m%d}-{secrets.token_hex(3).upper()}",
                "user_id": user_id,
                "shipping_address": shipping_address,
                "status": "pending",
                "created_at": now,
                "updated_at": now,
            }
            if request_id:
                order_document.update(
                    request_id=request_id,
                    checkout_fingerprint=fingerprint,
                )
            inserted = await database.orders.insert_one(order_document, session=transaction_session)
            if items is None:
                await database.carts.update_one(
                    {"user_id": user_id},
                    {"$set": {"items": [], "updated_at": now}},
                    session=transaction_session,
                )
            order_document["_id"] = inserted.inserted_id
            return order_document

        try:
            document = await session.with_transaction(create_order)
        except HTTPException:
            raise
        except DuplicateKeyError as exc:
            existing = (
                await database.orders.find_one(
                    {"user_id": user_id, "request_id": request_id},
                )
                if request_id
                else None
            )
            if existing is None:
                raise HTTPException(503, "Checkout could not be completed.") from exc
            document = replay(existing)
        except Exception as exc:
            raise HTTPException(
                status_code=503,
                detail="Checkout could not be completed. Please try again.",
            ) from exc
    return order_output(document)


async def list_customer_orders(database, user_id: ObjectId) -> list[dict]:
    cursor = database.orders.find({"user_id": user_id}).sort("created_at", -1).limit(50)
    return [order_output(document) async for document in cursor]


async def get_customer_order(database, user_id: ObjectId, order_id: str) -> dict:
    document = await database.orders.find_one(
        {
            "_id": parse_object_id(order_id),
            "user_id": user_id,
        }
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    return order_output(document)


async def list_all_orders(
    database,
    page: int = 1,
    page_size: int = 100,
    q: str = "",
    status: str = "",
) -> list[dict]:
    filters = {}
    if status:
        filters["status"] = status
    if q.strip():
        term = {"$regex": re.escape(q.strip()), "$options": "i"}
        filters["$or"] = [
            {field: term}
            for field in (
                "order_number",
                "shipping_address.recipient_name",
                "shipping_address.phone",
                "shipping_address.city",
                "items.sku",
                "items.name",
            )
        ]
    cursor = database.orders.find(filters).sort("created_at", -1)
    cursor = cursor.skip((page - 1) * page_size).limit(page_size)
    return [order_output(document) async for document in cursor]


async def update_order_status(database, order_id: str, new_status: str) -> dict:
    object_id = parse_object_id(order_id)
    document = await database.orders.find_one({"_id": object_id})
    if document is None:
        raise HTTPException(status_code=404, detail="Order not found.")

    allowed_transitions = {
        "pending": {"processing"},
        "processing": {"shipped"},
        "shipped": {"delivered"},
        "delivered": set(),
    }
    current_status = document["status"]
    if new_status != current_status and new_status not in allowed_transitions.get(
        current_status, set()
    ):
        raise HTTPException(
            status_code=409,
            detail=f"Order cannot transition from {current_status} to {new_status}.",
        )

    result = await database.orders.update_one(
        {"_id": object_id, "status": current_status},
        {"$set": {"status": new_status, "updated_at": datetime.now(UTC)}},
    )
    if result.matched_count != 1:
        raise HTTPException(409, "This order changed. Refresh orders before updating it.")
    updated = await database.orders.find_one({"_id": object_id})
    return order_output(updated)
