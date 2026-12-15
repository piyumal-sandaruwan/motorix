from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Exchange(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=2000, strict=True)
    reply: str = Field(min_length=1, max_length=8000, strict=True)


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=2000, strict=True)
    history: list[Exchange] = Field(default_factory=list, max_length=4)


class ProductHit(BaseModel):
    id: str = Field(pattern=r"^[a-fA-F0-9]{24}$")
    name: str
    sku: str
    price_lkr: int = Field(gt=0, strict=True)
    stock: int = Field(ge=0, strict=True)
    fitment: str | None = None


OrderLookup = Literal["latest", "recent", "specific", "follow_up"]


class ChatResponse(BaseModel):
    success: Literal[True] = True
    reply: str = Field(min_length=1)
    products: list[ProductHit] | None = None
    order_lookup: OrderLookup | None = None


class ChatError(BaseModel):
    success: Literal[False] = False
    detail: str
