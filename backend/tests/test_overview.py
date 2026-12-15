from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from bson import ObjectId
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.endpoints.overview import router
from app.core.dependencies import get_current_user, get_database
from app.services.overview import get_overview


@pytest.fixture
def database():
    orders = AsyncMock()
    orders.count_documents.side_effect = [205, 34]
    products = MagicMock()
    products.count_documents = AsyncMock(side_effect=[301, 55])
    cursor = MagicMock()
    cursor.sort.return_value = cursor
    cursor.skip.return_value = cursor
    cursor.limit.return_value = cursor
    cursor.__aiter__.return_value = [
        {"_id": ObjectId(), "name": "Out of stock part", "sku": "TEST-0", "stock": 0},
        {
            "_id": ObjectId(),
            "name": "Low stock part",
            "sku": "TEST-5",
            "stock": 5,
            "images": ["https://images.test/part.webp"],
        },
    ]
    products.find.return_value = cursor
    return SimpleNamespace(orders=orders, products=products)


@pytest.mark.asyncio
async def test_counts_cover_entire_database_and_alerts_paginate(database):
    result = await get_overview(database, page=3, page_size=10)
    assert result["total_orders"] == 205
    assert result["pending_orders"] == 34
    assert result["product_count"] == 301
    assert result["low_stock_count"] == 55
    database.orders.count_documents.assert_any_await({})
    database.orders.count_documents.assert_any_await({"status": "pending"})
    database.products.count_documents.assert_any_await({})
    query = {"active": True, "stock": {"$lte": 5}}
    database.products.count_documents.assert_any_await(query)
    database.products.find.assert_called_once_with(query)
    cursor = database.products.find.return_value
    cursor.sort.assert_called_once_with([("stock", 1), ("name", 1), ("_id", 1)])
    cursor.skip.assert_called_once_with(20)
    cursor.limit.assert_called_once_with(10)
    assert result["low_stock_items"][0]["image"] is None
    assert [p["stock"] for p in result["low_stock_items"]] == [0, 5]


@pytest.mark.asyncio
async def test_empty_store(database):
    database.orders.count_documents.side_effect = [0, 0]
    database.products.count_documents.side_effect = [0, 0]
    database.products.find.return_value.__aiter__.return_value = []
    result = await get_overview(database)
    assert result["total_orders"] == result["pending_orders"] == result["product_count"] == 0
    assert result["low_stock_count"] == 0
    assert result["low_stock_items"] == []


def test_admin_only_and_parameter_validation(database):
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    app.dependency_overrides[get_database] = lambda: database
    with TestClient(app) as client:
        path = "/api/v1/admin/overview"
        assert client.get(path).status_code == 401
        app.dependency_overrides[get_current_user] = lambda: {"role": "customer"}
        assert client.get(path).status_code == 403
        app.dependency_overrides[get_current_user] = lambda: {"role": "admin"}
        for query in ("page=0", "page_size=101", "threshold=-1", "threshold=1001"):
            assert client.get(path + "?" + query).status_code == 422
        response = client.get(path)
        assert response.status_code == 200
        assert response.json()["total_orders"] == 205
