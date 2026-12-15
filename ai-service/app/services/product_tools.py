"""Read-only LangChain tools backed by the existing public commerce API."""

from typing import Any

import httpx
from google.genai import types
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.schemas.chat import ChatResponse, ProductHit
from app.services.catalogue import Catalogue, CatalogueUnavailable, Listing, Search


class ProductReference(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str = Field(pattern=r"^[a-fA-F0-9]{24}$")


class ProductDetails(Listing):
    description: str


DETAIL_TOOLS = types.Tool(
    function_declarations=[
        types.FunctionDeclaration(
            name=name,
            description=description,
            parameters_json_schema=ProductReference.model_json_schema(),
        )
        for name, description in (
            ("get_product_details", "Get current details and price using a known product ID."),
            ("check_stock", "Check current stock using a known product ID."),
        )
    ]
)


class ProductTools:
    def __init__(self, catalogue: Catalogue) -> None:
        self.catalogue = catalogue
        self.tools = {
            "search_products": StructuredTool.from_function(
                coroutine=self.search_products,
                name="search_products",
                description="Search current Motorix products and vehicle fitments.",
                args_schema=Search,
            ),
            **{
                name: StructuredTool.from_function(
                    coroutine=method,
                    name=name,
                    description=description,
                    args_schema=ProductReference,
                )
                for name, method, description in (
                    ("get_product_details", self.get_product_details, "Read a product by ID."),
                    ("check_stock", self.check_stock, "Read current stock by product ID."),
                )
            },
        }

    async def search_products(self, **kwargs: Any) -> ChatResponse:
        return await self.catalogue.search(Search.model_validate(kwargs))

    async def get_product_details(self, product_id: str) -> ChatResponse:
        reference = ProductReference(product_id=product_id)
        try:
            response = await self.catalogue.client.get(f"products/{reference.product_id}")
            if response.status_code == 404:
                return ChatResponse(
                    reply="That product is unavailable. Please search again.", products=[]
                )
            response.raise_for_status()
            listing = ProductDetails.model_validate_json(response.content)
            if not listing.active:
                return ChatResponse(
                    reply="That product is unavailable. Please search again.", products=[]
                )
            return ChatResponse(
                reply=listing.description + "\nConfirm vehicle fitment before buying.",
                products=[ProductHit.model_validate(listing.model_dump(exclude={"fitment"}))],
            )
        except (httpx.HTTPError, ValidationError):
            raise CatalogueUnavailable from None

    async def check_stock(self, product_id: str) -> ChatResponse:
        # The detail API is the authoritative stock source. No separate endpoint is needed.
        return await self.get_product_details(product_id)
