from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from bson import ObjectId
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1.endpoints.orders import router
from app.core.dependencies import get_current_user, get_database
from app.schemas.order import CheckoutQuoteRequest, CheckoutRequest
from app.services.orders import checkout, quote_checkout

PRODUCT = ObjectId()
USER = ObjectId()
ADDRESS = {
    "recipient_name": "Test Customer",
    "phone": "0771234567",
    "address_line1": "10 Test Road",
    "city": "Colombo",
}
ITEMS = [{"product_id": str(PRODUCT), "quantity": 2}]
REQUEST = "12345678-1234-1234-1234-123456789012"


@pytest.fixture
def commerce():
    database = SimpleNamespace(products=AsyncMock(), orders=AsyncMock(), carts=AsyncMock())
    database.products.find_one.return_value = {
        "_id": PRODUCT,
        "active": True,
        "name": "Test brake pads",
        "sku": "TEST-BR",
        "price_lkr": 1000,
        "stock": 5,
    }
    database.products.update_one.return_value = SimpleNamespace(modified_count=1)
    database.orders.find_one.return_value = None
    database.orders.insert_one.return_value = SimpleNamespace(inserted_id=ObjectId())
    session = AsyncMock()

    async def transaction(operation):
        return await operation(session)

    session.with_transaction.side_effect = transaction
    manager = AsyncMock()
    manager.__aenter__.return_value = session
    client = SimpleNamespace(start_session=lambda: manager)
    return database, client, session


@pytest.mark.asyncio
async def test_quote_uses_live_price_without_reserving_stock(commerce):
    database, _, _ = commerce
    quote = await quote_checkout(database, ITEMS)
    assert quote["total_lkr"] == 2500
    assert quote["shipping_lkr"] == 500
    assert quote["items"][0]["quantity"] == 2
    database.products.update_one.assert_not_awaited()


@pytest.mark.asyncio
async def test_checkout_and_retry_only_deduct_once(commerce):
    database, client, session = commerce
    order = await checkout(database, client, USER, ADDRESS, ITEMS, 2500, REQUEST)
    assert order["status"] == "pending"
    assert order["total_lkr"] == 2500
    database.products.update_one.assert_awaited_once()
    assert database.products.update_one.await_args.kwargs["session"] == session
    database.carts.update_one.assert_not_awaited()
    document = database.orders.insert_one.await_args.args[0]
    database.orders.find_one.return_value = document
    repeated = await checkout(database, client, USER, ADDRESS, ITEMS, 2500, REQUEST)
    assert repeated["id"] == order["id"]
    database.orders.insert_one.assert_awaited_once()
    database.products.update_one.assert_awaited_once()
    with pytest.raises(HTTPException) as conflict:
        await checkout(database, client, USER, ADDRESS, ITEMS, 9999, REQUEST)
    assert conflict.value.status_code == 409


@pytest.mark.asyncio
@pytest.mark.parametrize("problem", ["price", "stock", "inactive"])
async def test_reject_stale_checkout_before_deducting(commerce, problem):
    database, client, _ = commerce
    if problem == "stock":
        database.products.find_one.return_value["stock"] = 1
    elif problem == "inactive":
        database.products.find_one.return_value = None
    with pytest.raises(HTTPException) as conflict:
        await checkout(database, client, USER, ADDRESS, ITEMS, 3000, REQUEST)
    assert conflict.value.status_code == 409
    database.products.update_one.assert_not_awaited()
    database.orders.insert_one.assert_not_awaited()


@pytest.mark.asyncio
async def test_stock_race_returns_conflict(commerce):
    database, client, _ = commerce
    database.products.update_one.return_value.modified_count = 0
    with pytest.raises(HTTPException) as conflict:
        await checkout(database, client, USER, ADDRESS, ITEMS, 2500, REQUEST)
    assert conflict.value.status_code == 409
    database.orders.insert_one.assert_not_awaited()


@pytest.mark.asyncio
async def test_database_failure_is_safe(commerce):
    database, client, session = commerce
    session.with_transaction.side_effect = RuntimeError("internal credentials")
    with pytest.raises(HTTPException) as failure:
        await checkout(database, client, USER, ADDRESS, ITEMS, 2500, REQUEST)
    assert failure.value.status_code == 503
    assert "credentials" not in failure.value.detail


def test_request_validation():
    for items in [
        [],
        ITEMS * 2,
        [{"product_id": "../admin", "quantity": 1}],
        [{"product_id": str(PRODUCT), "quantity": 21}],
    ]:
        with pytest.raises(ValidationError):
            CheckoutQuoteRequest(items=items)
    with pytest.raises(ValidationError):
        CheckoutRequest(shipping_address=ADDRESS, cart={"items": ITEMS})


def test_customer_authorization(commerce):
    database, client, _ = commerce
    app = FastAPI()
    app.state.mongo_client = client
    app.include_router(router, prefix="/api/v1")
    app.dependency_overrides[get_database] = lambda: database
    with TestClient(app) as browser:
        assert browser.post("/api/v1/orders/quote", json={"items": ITEMS}).status_code == 401
        app.dependency_overrides[get_current_user] = lambda: {"_id": USER, "role": "admin"}
        assert browser.post("/api/v1/orders/quote", json={"items": ITEMS}).status_code == 403
        app.dependency_overrides[get_current_user] = lambda: {"_id": USER, "role": "customer"}
        assert (
            browser.post("/api/v1/orders/quote", json={"items": ITEMS}).json()["total_lkr"] == 2500
        )
        placed = browser.post(
            "/api/v1/orders/checkout",
            json={
                "shipping_address": ADDRESS,
                "cart": {"items": ITEMS},
                "expected_total_lkr": 2500,
                "request_id": REQUEST,
            },
        )
        assert placed.status_code == 201
        assert placed.json()["status"] == "pending"
        assert placed.json()["total_lkr"] == 2500
