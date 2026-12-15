import asyncio


async def get_overview(database, page: int = 1, page_size: int = 10, threshold: int = 5) -> dict:
    low_stock = {"active": True, "stock": {"$lte": threshold}}
    total, pending, products, alerts = await asyncio.gather(
        database.orders.count_documents({}),
        database.orders.count_documents({"status": "pending"}),
        database.products.count_documents({}),
        database.products.count_documents(low_stock),
    )
    cursor = database.products.find(low_stock).sort([("stock", 1), ("name", 1), ("_id", 1)])
    cursor = cursor.skip((page - 1) * page_size).limit(page_size)
    items = [
        {
            "id": str(product["_id"]),
            "name": product["name"],
            "sku": product["sku"],
            "stock": product["stock"],
            "image": (product.get("images") or [None])[0],
        }
        async for product in cursor
    ]
    return {
        "total_orders": total,
        "pending_orders": pending,
        "product_count": products,
        "low_stock_count": alerts,
        "low_stock_threshold": threshold,
        "low_stock_items": items,
        "page": page,
        "page_size": page_size,
    }
