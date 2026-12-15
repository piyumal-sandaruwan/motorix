import logging
from collections.abc import Iterator
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient
from google.genai.errors import APIError
from pydantic import SecretStr

from app.core.config import NAMES, Settings, load_settings
from app.main import create_app
from app.services.catalogue import Fitment, Search

CHAT = "/api/v1/chat"
FAKE_KEY = "mock-only-credential"


def test_browser_preflight(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    headers = {
        "Origin": "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
    }
    result = client.options(CHAT, headers=headers)
    assert result.status_code == 200
    assert result.headers["access-control-allow-origin"] == headers["Origin"]
    headers["Origin"] = "https://unrelated.example"
    assert client.options(CHAT, headers=headers).status_code == 400
    generate.assert_not_awaited()


def test_follow_up(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    previous = {"message": "I need a part", "reply": "Which vehicle?"}
    payload = {"message": "Toyota Aqua", "history": [previous]}
    assert client.post(CHAT, json=payload).status_code == 200
    contents = generate.await_args.kwargs["contents"]
    assert [(turn.role, turn.parts[0].text) for turn in contents] == [
        ("user", previous["message"]),
        ("model", previous["reply"]),
        ("user", "Toyota Aqua"),
    ]
    assert client.post(CHAT, json={**payload, "history": [previous] * 5}).status_code == 422
    generate.assert_awaited_once()


@pytest.fixture
def chat_client() -> Iterator[tuple[TestClient, AsyncMock]]:
    settings = Settings(api_key=SecretStr(FAKE_KEY))
    with patch("app.services.gemini_service.genai.Client") as factory:
        sdk = factory.return_value
        generate = AsyncMock(return_value=SimpleNamespace(text="  What year is your car?  "))
        sdk.aio.models.generate_content = generate
        sdk.aio.aclose = AsyncMock()
        with TestClient(create_app(settings)) as client:
            yield client, generate
        sdk.aio.aclose.assert_awaited_once()
        sdk.close.assert_called_once()


def test_health(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    generate.assert_not_awaited()


def test_chat(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    response = client.post(CHAT, json={"message": "  I need a filter  "})
    assert response.status_code == 200
    assert response.json() == {"success": True, "reply": "What year is your car?"}
    generate.assert_awaited_once()
    args = generate.await_args.kwargs
    assert args["contents"] == "I need a filter"
    assert args["model"] == Settings().model
    assert "Motorix" in args["config"].system_instruction


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"message": ""},
        {"message": "  "},
        {"message": 123},
        {"message": "a" * 2001},
        {"message": "hello", "extra": "private"},
    ],
)
def test_invalid(chat_client: tuple[TestClient, AsyncMock], body: dict[str, object]) -> None:
    client, generate = chat_client
    response = client.post(CHAT, json=body)
    assert response.status_code == 422
    assert response.json()["success"] is False
    assert "private" not in response.text
    generate.assert_not_awaited()


@pytest.mark.parametrize(
    ("failure", "status"),
    [
        (APIError(403, {"error": {"message": FAKE_KEY}}), 502),
        (APIError(429, {"error": {"message": FAKE_KEY}}), 429),
        (APIError(503, {"error": {"message": FAKE_KEY}}), 503),
        (TimeoutError(FAKE_KEY), 504),
        (RuntimeError(FAKE_KEY), 502),
    ],
)
def test_failures(
    chat_client: tuple[TestClient, AsyncMock],
    failure: Exception,
    status: int,
    caplog: pytest.LogCaptureFixture,
) -> None:
    client, generate = chat_client
    generate.side_effect = failure
    with caplog.at_level(logging.INFO):
        response = client.post(CHAT, json={"message": "private message"})
    assert response.status_code == status
    assert response.json()["success"] is False
    for sensitive in (FAKE_KEY, "private message"):
        assert sensitive not in response.text + caplog.text


def test_no_text(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    generate.return_value = SimpleNamespace(text=None)
    assert client.post(CHAT, json={"message": "hello"}).status_code == 502


def test_missing_key() -> None:
    with (
        patch("app.services.gemini_service.genai.Client") as factory,
        TestClient(create_app(Settings())) as client,
    ):
        assert client.get("/health").status_code == 503
        assert client.post(CHAT, json={"message": "hello"}).status_code == 503
        factory.assert_not_called()


def test_config_priority(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    for name in NAMES:
        monkeypatch.delenv(name, raising=False)
    backend = tmp_path / "backend"
    service = tmp_path / "ai-service"
    backend.mkdir()
    service.mkdir()
    (backend / ".env").write_text(f"GEMINI_API_KEY={FAKE_KEY}\nGEMINI_MODEL=\nOTHER=ignore")
    settings = load_settings(service)
    assert settings.api_key == SecretStr(FAKE_KEY)
    assert settings.model == Settings().model
    assert FAKE_KEY not in repr(settings)
    (service / ".env").write_text("GEMINI_MODEL=gemini-2.5-flash")
    assert load_settings(service).model == "gemini-2.5-flash"
    monkeypatch.setenv("GEMINI_MODEL", "gemini-flash-latest")
    assert load_settings(service).model == "gemini-flash-latest"


@pytest.mark.parametrize("scope", ["latest", "specific", "recent", "follow_up"])
def test_tracking_returns_only_scope(chat_client: tuple[TestClient, AsyncMock], scope: str) -> None:
    client, generate = chat_client
    call = SimpleNamespace(name="track_orders", args={"scope": scope, "user_id": "ignored"})
    generate.return_value = SimpleNamespace(function_calls=[call], text="Delivered yesterday")
    with patch.object(client.app.state.gemini.catalogue.client, "get") as get:
        response = client.post(CHAT, json={"message": "Track my order"})
        get.assert_not_called()
    assert response.json() == {
        "success": True,
        "reply": "Check delivery status in My orders.",
        "order_lookup": scope,
    }


def test_reject_order_mutation(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    for name in ("cancel_order", "track_orders"):
        call = SimpleNamespace(name=name, args={"scope": "cancel"})
        generate.return_value = SimpleNamespace(function_calls=[call], text="Cancelled")
        response = client.post(CHAT, json={"message": "Cancel my order"})
        assert "order_lookup" not in response.json()
        assert "Cancelled" not in response.text


def test_live_search(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    vehicle = {"make": "Toyota", "model": "Aqua", "year": 2015}
    product = {
        "id": "a" * 24,
        "name": "Brake Disc & Pad Kit",
        "sku": "MX-BR-101",
        "brand": "Motorix",
        "part_number": "BR-101",
        "price_lkr": 24900,
        "stock": 12,
        "active": True,
        "fitments": [{**vehicle, "engine": "1.5L Hybrid", "chassis_code": "NHP10"}],
    }
    call = SimpleNamespace(name="search_products", args={**vehicle, "q": "brake pads"})
    generate.return_value = SimpleNamespace(function_calls=[call], text="Fake price 12345")
    request = httpx.Request("GET", "http://store.test/products")

    def page(items: list[dict]) -> httpx.Response:
        return httpx.Response(200, json={"pages": 1, "items": items}, request=request)

    with patch.object(
        client.app.state.gemini.catalogue.client, "get", new_callable=AsyncMock
    ) as get:
        get.return_value = page([product, {**product, "active": False}])
        response = client.post(CHAT, json={"message": "2015 Toyota Aqua brake pads?"})
        assert get.await_args.args[0] == "products"
        assert get.await_args.kwargs["params"]["year"] == "2015"
        assert response.status_code == 200
        assert "12345" not in response.text
        (hit,) = response.json()["products"]
        assert (hit["price_lkr"], hit["stock"]) == (24900, 12)
        assert "NHP10" in hit["fitment"]

        get.return_value = page([{**product, "stock": 0, "price_lkr": 27000}])
        updated = client.post(CHAT, json={"message": "Check again"}).json()["products"][0]
        assert (updated["stock"], updated["price_lkr"]) == (0, 27000)
        call.args["year"] = 2019
        assert client.post(CHAT, json={"message": "2019?"}).json()["products"] == []

        get.side_effect = httpx.ReadTimeout("internal details")
        failure = client.post(CHAT, json={"message": "Check again"})
        assert failure.status_code == 503
        assert failure.json()["code"] == "catalogue_unavailable"
        assert "internal details" not in failure.text


def test_fitment_does_not_mix_variants() -> None:
    common = {"make": "Toyota", "model": "Aqua", "year": 2015}
    search = Search(**common, engine="1.5L", chassis_code="NHP10")
    assert Fitment(**common, engine="1.5 L Hybrid", chassis_code="NHP10").matches(search)
    assert not Fitment(**common, engine="1.5L", chassis_code="different").matches(search)
    assert not Fitment(**common, engine="2.0L", chassis_code="NHP10").matches(search)


@pytest.mark.parametrize("tool", ["get_product_details", "check_stock"])
def test_product_detail_tools(chat_client: tuple[TestClient, AsyncMock], tool: str) -> None:
    client, generate = chat_client
    product_id = "b" * 24
    generate.return_value = SimpleNamespace(
        function_calls=[SimpleNamespace(name=tool, args={"product_id": product_id})],
        text="Invented 99999",
    )
    product = {
        "id": product_id,
        "name": "Battery",
        "sku": "BAT-01",
        "price_lkr": 12000,
        "stock": 0,
        "active": True,
        "brand": "Motorix",
        "part_number": "BAT-01",
        "fitments": [],
        "description": "Catalogue battery description",
    }
    request = httpx.Request("GET", "http://store.test/products/" + product_id)
    with patch.object(
        client.app.state.gemini.catalogue.client, "get", new_callable=AsyncMock
    ) as get:
        get.return_value = httpx.Response(200, json=product, request=request)
        result = client.post(CHAT, json={"message": "Check this product"})
        assert result.status_code == 200
        assert result.json()["products"][0]["stock"] == 0
        assert result.json()["products"][0]["price_lkr"] == 12000
        assert "99999" not in result.text
        get.assert_awaited_once_with("products/" + product_id)
        get.return_value = httpx.Response(404, request=request)
        assert client.post(CHAT, json={"message": "Again"}).json()["products"] == []
        get.return_value = httpx.Response(500, request=request)
        assert client.post(CHAT, json={"message": "Again"}).status_code == 503


def test_tool_arguments_are_validated(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    with patch.object(client.app.state.gemini.catalogue.client, "get") as get:
        for name, arguments in [
            ("check_stock", {"product_id": "../admin"}),
            ("get_product_details", {"product_id": "b" * 24, "url": "https://evil.test"}),
            ("search_products", {"year": 1800}),
        ]:
            generate.return_value = SimpleNamespace(
                function_calls=[SimpleNamespace(name=name, args=arguments)]
            )
            assert client.post(CHAT, json={"message": "Check it"}).status_code == 502
        get.assert_not_called()


def test_general_route_no_product_calls(chat_client: tuple[TestClient, AsyncMock]) -> None:
    client, generate = chat_client
    with patch.object(client.app.state.gemini.catalogue.client, "get") as get:
        assert client.post(CHAT, json={"message": "Hello"}).status_code == 200
        get.assert_not_called()
        generate.assert_awaited_once()


def test_recursion_failure_is_safe(chat_client: tuple[TestClient, AsyncMock]) -> None:
    from langgraph.errors import GraphRecursionError

    client, _ = chat_client
    with patch.object(
        client.app.state.gemini.graph,
        "ainvoke",
        new_callable=AsyncMock,
        side_effect=GraphRecursionError("private"),
    ):
        response = client.post(CHAT, json={"message": "Hello"})
        assert response.status_code == 502
        assert "private" not in response.text
