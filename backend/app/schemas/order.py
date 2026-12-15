from pydantic import Field, field_validator, model_validator

from app.schemas.common import APIModel


class ShippingAddress(APIModel):
    recipient_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=7, max_length=25)
    address_line1: str = Field(min_length=3, max_length=200)
    address_line2: str | None = Field(default=None, max_length=200)
    city: str = Field(min_length=2, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)


class CheckoutItem(APIModel):
    product_id: str = Field(pattern=r"^[a-fA-F0-9]{24}$")
    quantity: int = Field(ge=1, le=20)

    @field_validator("product_id")
    @classmethod
    def canonical_id(cls, value: str) -> str:
        return value.lower()


class CheckoutQuoteRequest(APIModel):
    items: list[CheckoutItem] = Field(min_length=1, max_length=50)

    @model_validator(mode="after")
    def unique_products(self):
        if len({item.product_id for item in self.items}) != len(self.items):
            raise ValueError("Each product must appear once.")
        return self


class CheckoutRequest(APIModel):
    shipping_address: ShippingAddress
    cart: CheckoutQuoteRequest | None = None
    expected_total_lkr: int | None = Field(default=None, gt=0)
    request_id: str | None = Field(default=None, pattern=r"^[a-fA-F0-9-]{36}$")

    @model_validator(mode="after")
    def require_review(self):
        if self.cart is not None and (self.expected_total_lkr is None or self.request_id is None):
            raise ValueError("Review the checkout total and supply a request ID.")
        return self


class OrderStatusUpdate(APIModel):
    status: str = Field(pattern=r"^(processing|shipped|delivered)$")


class OrderItemResponse(APIModel):
    product_id: str
    name: str
    sku: str
    quantity: int
    unit_price_lkr: int
    line_total_lkr: int


class CheckoutQuoteResponse(APIModel):
    items: list[OrderItemResponse]
    subtotal_lkr: int
    shipping_lkr: int
    total_lkr: int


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
