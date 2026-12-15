from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from bson import ObjectId
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.api.v1.endpoints.orders import router
from app.core.dependencies import get_current_user, get_database
from app.services.orders import list_all_orders, update_order_status

IDENTITY = ObjectId()


def document(status="pending"):
    return {
        "_id": IDENTITY,
        "order_number": "MTR-TEST-001",
        "status": status,
        "items": [
            {
                "product_id": str(ObjectId()),
                "name": "Brake pads",
                "sku": "TEST-BR",
                "quantity": 2,
                "unit_price_lkr": 1000,
                "line_total_lkr": 2000,
            }
        ],
        "subtotal_lkr": 2000,
        "shipping_lkr": 500,
        "total_lkr": 2500,
        "shipping_address": {
            "recipient_name": "Test Customer",
            "phone": "0771234567",
            "address_line1": "10 Test Road",
            "city": "Colombo",
        },
        "created_at": datetime.now(UTC),
    }


@pytest.mark.asyncio
async def test_search_and_pagination():
    cursor = MagicMock()
    cursor.sort.return_value = cursor
    cursor.skip.return_value = cursor
    cursor.limit.return_value = cursor
    cursor.__aiter__.return_value = [document()]
    orders = MagicMock()
    orders.find.return_value = cursor
    result = await list_all_orders(SimpleNamespace(orders=orders), 2, 25, "MTR.*", "shipped")
    filters = orders.find.call_args.args[0]
    assert filters["status"] == "shipped"
    assert filters["$or"][0]["order_number"]["$regex"] == r"MTR\.\*"
    cursor.skip.assert_called_once_with(25)
    cursor.limit.assert_called_once_with(25)
    assert len(result) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "before,after",
    [
        ("pending", "processing"),
        ("processing", "shipped"),
        ("shipped", "delivered"),
    ],
)
async def test_forward_transitions(before, after):
    orders = AsyncMock()
    orders.find_one.side_effect = [document(before), document(after)]
    orders.update_one.return_value.matched_count = 1
    result = await update_order_status(SimpleNamespace(orders=orders), str(IDENTITY), after)
    assert result["status"] == after
    query, update = orders.update_one.await_args.args
    assert query == {"_id": IDENTITY, "status": before}
    assert update["$set"]["status"] == after


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "before,after",
    [
        ("pending", "delivered"),
        ("processing", "pending"),
        ("delivered", "shipped"),
    ],
)
async def test_invalid_transitions(before, after):
    orders = AsyncMock()
    orders.find_one.return_value = document(before)
    with pytest.raises(HTTPException) as failure:
        await update_order_status(SimpleNamespace(orders=orders), str(IDENTITY), after)
    assert failure.value.status_code == 409
    orders.update_one.assert_not_awaited()


@pytest.mark.asyncio
async def test_stale_and_missing_orders():
    orders = AsyncMock()
    orders.find_one.return_value = document()
    orders.update_one.return_value.matched_count = 0
    with pytest.raises(HTTPException) as conflict:
        await update_order_status(SimpleNamespace(orders=orders), str(IDENTITY), "processing")
    assert conflict.value.status_code == 409
    orders.find_one.return_value = None
    with pytest.raises(HTTPException) as missing:
        await update_order_status(SimpleNamespace(orders=orders), str(IDENTITY), "processing")
    assert missing.value.status_code == 404


def test_admin_authorization_and_api_validation():
    orders = AsyncMock()
    orders.find_one.side_effect = [document(), document("processing")]
    orders.update_one.return_value.matched_count = 1
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    app.dependency_overrides[get_database] = lambda: SimpleNamespace(orders=orders)
    path = f"/api/v1/orders/admin/{IDENTITY}/status"
    with TestClient(app) as client:
        assert client.get("/api/v1/orders/admin/all").status_code == 401
        assert client.patch(path, json={"status": "processing"}).status_code == 401
        app.dependency_overrides[get_current_user] = lambda: {"role": "customer"}
        assert client.get("/api/v1/orders/admin/all").status_code == 403
        assert client.patch(path, json={"status": "processing"}).status_code == 403
        app.dependency_overrides[get_current_user] = lambda: {"role": "admin"}
        assert client.get("/api/v1/orders/admin/all?page=0").status_code == 422
        assert client.get("/api/v1/orders/admin/all?status=cancelled").status_code == 422
        assert client.patch(path, json={"status": "cancelled"}).status_code == 422
        response = client.patch(path, json={"status": "processing"})
        assert response.status_code == 200
        assert response.json()["status"] == "processing"
