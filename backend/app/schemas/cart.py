from pydantic import Field

from app.schemas.common import APIModel


class CartItemRequest(APIModel):
    product_id: str
    quantity: int = Field(ge=1, le=20)


class CartItemResponse(APIModel):
    product_id: str
    name: str
    sku: str
    image: str | None = None
    unit_price_lkr: int
    quantity: int
    line_total_lkr: int


class CartResponse(APIModel):
    items: list[CartItemResponse]
    subtotal_lkr: int


class CartQuantityUpdate(APIModel):
    quantity: int = Field(ge=1, le=20)
