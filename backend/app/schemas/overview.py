from pydantic import Field

from app.schemas.common import APIModel


class StockAlert(APIModel):
    id: str
    name: str
    sku: str
    stock: int = Field(ge=0)
    image: str | None = None


class AdminOverview(APIModel):
    total_orders: int = Field(ge=0)
    pending_orders: int = Field(ge=0)
    product_count: int = Field(ge=0)
    low_stock_count: int = Field(ge=0)
    low_stock_threshold: int
    low_stock_items: list[StockAlert]
    page: int
    page_size: int
