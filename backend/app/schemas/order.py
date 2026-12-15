from pydantic import Field

from app.schemas.common import APIModel


class ShippingAddress(APIModel):
    recipient_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=7, max_length=25)
    address_line1: str = Field(min_length=3, max_length=200)
    address_line2: str | None = Field(default=None, max_length=200)
    city: str = Field(min_length=2, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)


class CheckoutRequest(APIModel):
    shipping_address: ShippingAddress


class OrderStatusUpdate(APIModel):
    status: str = Field(pattern=r"^(processing|shipped|delivered)$")


class OrderItemResponse(APIModel):
    product_id: str
    name: str
    sku: str
    quantity: int
    unit_price_lkr: int
    line_total_lkr: int


class OrderResponse(APIModel):
    id: str
    order_number: str
    status: str
    items: list[OrderItemResponse]
    subtotal_lkr: int
    shipping_lkr: int
    total_lkr: int
    shipping_address: ShippingAddress
    created_at: str
