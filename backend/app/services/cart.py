from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException

from app.core.object_id import parse_object_id


async def get_cart(database, user_id: ObjectId) -> dict:
    cart = await database.carts.find_one({"user_id": user_id})
    if cart is None:
        cart = {"user_id": user_id, "items": []}

    output_items = []
    subtotal = 0
    for item in cart.get("items", []):
        product = await database.products.find_one({
            "_id": item["product_id"],
            "active": True,
        })
        if product is None:
            continue
        quantity = item["quantity"]
        line_total = product["price_lkr"] * quantity
        subtotal += line_total
        output_items.append({
            "product_id": str(product["_id"]),
            "name": product["name"],
            "sku": product["sku"],
            "image": (product.get("images") or [None])[0],
            "unit_price_lkr": product["price_lkr"],
            "quantity": quantity,
            "line_total_lkr": line_total,
        })
    return {"items": output_items, "subtotal_lkr": subtotal}


async def add_cart_item(database, user_id: ObjectId, product_id: str, quantity: int) -> dict:
    product_object_id = parse_object_id(product_id)
    product = await database.products.find_one({
        "_id": product_object_id,
        "active": True,
    })
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    if product["stock"] < quantity:
        raise HTTPException(status_code=409, detail="Requested quantity is not available.")

    cart = await database.carts.find_one({"user_id": user_id})
    now = datetime.now(timezone.utc)
    if cart is None:
        await database.carts.insert_one({
            "user_id": user_id,
            "items": [{"product_id": product_object_id, "quantity": quantity}],
            "updated_at": now,
        })
    else:
        items = cart.get("items", [])
        existing = next((item for item in items if item["product_id"] == product_object_id), None)
        if existing:
            new_quantity = existing["quantity"] + quantity
            if new_quantity > product["stock"]:
                raise HTTPException(status_code=409, detail="Requested quantity exceeds available stock.")
            await database.carts.update_one(
                {"user_id": user_id, "items.product_id": product_object_id},
                {"$inc": {"items.$.quantity": quantity}, "$set": {"updated_at": now}},
            )
        else:
            await database.carts.update_one(
                {"user_id": user_id},
                {"$push": {"items": {"product_id": product_object_id, "quantity": quantity}}, "$set": {"updated_at": now}},
            )
    return await get_cart(database, user_id)


async def update_cart_item(database, user_id: ObjectId, product_id: str, quantity: int) -> dict:
    product_object_id = parse_object_id(product_id)
    product = await database.products.find_one({"_id": product_object_id, "active": True})
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    if quantity > product["stock"]:
        raise HTTPException(status_code=409, detail="Requested quantity exceeds available stock.")
    result = await database.carts.update_one(
        {"user_id": user_id, "items.product_id": product_object_id},
        {"$set": {"items.$.quantity": quantity, "updated_at": datetime.now(timezone.utc)}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cart item not found.")
    return await get_cart(database, user_id)


async def remove_cart_item(database, user_id: ObjectId, product_id: str) -> dict:
    product_object_id = parse_object_id(product_id)
    await database.carts.update_one(
        {"user_id": user_id},
        {"$pull": {"items": {"product_id": product_object_id}}, "$set": {"updated_at": datetime.now(timezone.utc)}},
    )
    return await get_cart(database, user_id)
