from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from pymongo import AsyncMongoClient

from app.core.config import settings


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    client = AsyncMongoClient(
        settings.mongodb_uri,
        serverSelectionTimeoutMS=5000,
        connectTimeoutMS=5000,
        appname="MotorixAPI",
    )
    app.state.mongo_client = client
    app.state.db = client[settings.mongodb_database]

    try:
        await client.admin.command("ping")
        yield
    finally:
        await client.close()


async def create_indexes(database) -> None:
    await database.users.create_index("email", unique=True)
    await database.products.create_index("slug", unique=True)
    await database.products.create_index("sku", unique=True)
    await database.products.create_index([("active", 1), ("category_slug", 1)])
    await database.products.create_index("fitments.make")
    await database.products.create_index("fitments.model")
    await database.categories.create_index("slug", unique=True)
    await database.vehicles.create_index(
        [("make", 1), ("model", 1), ("year", 1), ("engine", 1)],
        unique=True,
    )
    await database.carts.create_index("user_id", unique=True)
    await database.orders.create_index("order_number", unique=True)
    await database.orders.create_index(
        [("user_id", 1), ("request_id", 1)],
        unique=True,
        partialFilterExpression={"request_id": {"$type": "string"}},
    )
    await database.orders.create_index([("user_id", 1), ("created_at", -1)])
    await database.support_tickets.create_index([("user_id", 1), ("created_at", -1)])
