import secrets
from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException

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


async def checkout(database, mongo_client, user_id: ObjectId, shipping_address: dict) -> dict:
    async with mongo_client.start_session() as session:
        async def create_order(transaction_session):
            cart = await database.carts.find_one({"user_id": user_id}, session=transaction_session)
            if cart is None or not cart.get("items"):
                raise HTTPException(status_code=400, detail="Your cart is empty.")

            order_items = []
            subtotal = 0
            for cart_item in cart["items"]:
                product = await database.products.find_one(
                    {"_id": cart_item["product_id"], "active": True},
                    session=transaction_session,
                )
                if product is None:
                    raise HTTPException(status_code=409, detail="A product in your cart is no longer available.")

                quantity = cart_item["quantity"]
                stock_update = await database.products.update_one(
                    {"_id": product["_id"], "active": True, "stock": {"$gte": quantity}},
                    {"$inc": {"stock": -quantity}},
                    session=transaction_session,
                )
                if stock_update.modified_count != 1:
                    raise HTTPException(status_code=409, detail=f"Insufficient stock for {product['name']}.")

                line_total = product["price_lkr"] * quantity
                subtotal += line_total
                order_items.append({
                    "product_id": str(product["_id"]),
                    "name": product["name"],
                    "sku": product["sku"],
                    "quantity": quantity,
                    "unit_price_lkr": product["price_lkr"],
                    "line_total_lkr": line_total,
                })

            now = datetime.now(timezone.utc)
            order_document = {
                "order_number": f"MTR-{now:%Y%m%d}-{secrets.token_hex(3).upper()}",
                "user_id": user_id,
                "items": order_items,
                "subtotal_lkr": subtotal,
                "shipping_lkr": SHIPPING_FEE_LKR,
                "total_lkr": subtotal + SHIPPING_FEE_LKR,
                "shipping_address": shipping_address,
                "status": "pending",
                "created_at": now,
                "updated_at": now,
            }
            inserted = await database.orders.insert_one(order_document, session=transaction_session)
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
    document = await database.orders.find_one({
        "_id": parse_object_id(order_id),
        "user_id": user_id,
    })
    if document is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    return order_output(document)


async def list_all_orders(database) -> list[dict]:
    cursor = database.orders.find({}).sort("created_at", -1).limit(100)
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
    if new_status != current_status and new_status not in allowed_transitions.get(current_status, set()):
        raise HTTPException(
            status_code=409,
            detail=f"Order cannot transition from {current_status} to {new_status}.",
        )

    await database.orders.update_one(
        {"_id": object_id, "status": current_status},
        {"$set": {"status": new_status, "updated_at": datetime.now(timezone.utc)}},
    )
    updated = await database.orders.find_one({"_id": object_id})
    return order_output(updated)
