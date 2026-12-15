import asyncio
import re
from typing import Literal

import httpx
from google.genai import types
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.schemas.chat import ChatResponse, ProductHit


class Search(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    q: str = Field("", max_length=100)
    category: str = Field("", max_length=80)
    make: str = Field("", max_length=60)
    model: str = Field("", max_length=80)
    year: int | None = Field(None, ge=1950, le=2100)
    engine: str = Field("", max_length=80)
    chassis_code: str = Field("", max_length=80)
    language: Literal["en", "si", "ta"] = "en"
    cheapest: bool = False


SEARCH_TOOL = types.Tool(
    function_declarations=[
        types.FunctionDeclaration(
            name="search_products",
            description="Read current Motorix products, prices, stock and vehicle fitments.",
            parameters_json_schema={
                "type": "object",
                "properties": {
                    "q": {
                        "type": "string",
                        "description": (
                            "Singular English keyword, brand, SKU or part number, e.g. "
                            "brake pad, oil, battery, MX-BR-101. Omit for vehicle-only searches."
                        ),
                    },
                    "category": {
                        "type": "string",
                        "description": (
                            "Whole category only: brakes, engine, lighting, suspension, wheels, "
                            "batteries. Omit for specific parts."
                        ),
                    },
                    "make": {"type": "string"},
                    "model": {"type": "string"},
                    "year": {"type": "integer"},
                    "engine": {
                        "type": "string",
                        "description": "Only when supplied by the customer.",
                    },
                    "chassis_code": {"type": "string"},
                    "language": {"type": "string", "enum": ["en", "si", "ta"]},
                    "cheapest": {"type": "boolean", "description": "Sort lowest price first."},
                },
            },
        )
    ]
)


class Fitment(BaseModel):
    make: str
    model: str
    year: int
    engine: str | None = None
    chassis_code: str | None = None

    def matches(self, search: Search) -> bool:
        for key in ("make", "model", "year", "chassis_code"):
            expected = getattr(search, key)
            if expected and str(expected).casefold() != str(getattr(self, key) or "").casefold():
                return False
        if search.engine:
            engine = re.sub(r"(?<=\d)\s+(?=L\b)", "", self.engine or "", flags=re.I)
            query = re.sub(r"(?<=\d)\s+(?=L\b)", "", search.engine, flags=re.I)
            return bool(re.search(r"(?<![\w.])" + re.escape(query) + r"(?![\w.])", engine, re.I))
        return True

    def label(self) -> str:
        return " · ".join(
            filter(None, [f"{self.make} {self.model} {self.year}", self.engine, self.chassis_code])
        )


class Listing(ProductHit):
    active: bool
    part_number: str
    brand: str
    fitments: list[Fitment]


class Results(BaseModel):
    pages: int
    items: list[Listing]


class CatalogueUnavailable(Exception):
    pass


MESSAGES = {
    "en": (
        "Here are the current Motorix listings.",
        "These listings match your vehicle details. Check engine and chassis before buying.",
        "No matching listings found. Can you check the part number or vehicle details?",
        "To check fitment, what are the vehicle make, model and year?",
    ),
    "si": (
        "Motorix හි දැනට ඇති භාණ්ඩ මෙන්න.",
        "ඔබ ලබා දුන් වාහන විස්තරවලට ගැළපෙන ලැයිස්තු මෙන්න. මිලදී ගැනීමට පෙර එන්ජිම සහ චැසි අංකය පරීක්ෂා කරන්න.",
        "ගැළපෙන භාණ්ඩ හමු නොවීය. කොටස් අංකය හෝ වාහන විස්තර පරීක්ෂා කළ හැකිද?",
        "වාහනයේ නිෂ්පාදකයා, මාදිලිය සහ වර්ෂය සඳහන් කරන්න.",
    ),
    "ta": (
        "Motorix இல் உள்ள தற்போதைய பொருட்கள் இதோ.",
        "உங்கள் வாகன விவரங்களுடன் பொருந்தும் பட்டியல் இது. "
        "வாங்கும் முன் எஞ்சின் மற்றும் சேசிஸ் விவரங்களைச் சரிபார்க்கவும்.",
        "பொருத்தமான பொருட்கள் இல்லை. பாக எண் அல்லது வாகன விவரங்களைச் சரிபார்க்க முடியுமா?",
        "வாகனத்தின் தயாரிப்பு நிறுவனம், மாடல் மற்றும் ஆண்டைக் குறிப்பிடவும்.",
    ),
}


class Catalogue:
    def __init__(self, base_url: str) -> None:
        self.client = httpx.AsyncClient(
            base_url=base_url.rstrip("/") + "/", timeout=5, trust_env=False
        )

    async def search(self, search: Search) -> ChatResponse:
        messages = MESSAGES[search.language]
        vehicle = bool(
            search.make or search.model or search.year or search.engine or search.chassis_code
        )
        complete = bool(search.make and search.model and search.year)
        params = {
            key: str(value)
            for key, value in search.model_dump().items()
            if value and key not in {"language", "cheapest", "engine", "q"}
        }
        # The API searches literal substrings. Match split names like "Brake Disc & Pad Kit"
        # by searching the first keyword and verifying the remaining terms locally.
        aliases = {
            "batteries": "battery",
            "wheels": "wheel",
            "pads": "pad",
            "filters": "filter",
            "headlights": "headlight",
            "brakes": "brake",
        }
        words = [aliases.get(word, word) for word in search.q.casefold().split()]
        if words:
            params["q"] = words[0]
        hits: list[ProductHit] = []
        try:
            async with asyncio.timeout(7):
                page = 1
                while True:
                    response = await self.client.get(
                        "products", params={**params, "page": page, "page_size": 50}
                    )
                    response.raise_for_status()
                    result = Results.model_validate_json(response.content)
                    for item in result.items:
                        if not item.active:
                            continue
                        text = f"{item.name} {item.sku} {item.part_number} {item.brand}".casefold()
                        if not all(word in text for word in words):
                            continue
                        match = next((v for v in item.fitments if v.matches(search)), None)
                        if vehicle and not match:
                            continue
                        hits.append(
                            ProductHit(
                                id=item.id,
                                name=item.name,
                                sku=item.sku,
                                price_lkr=item.price_lkr,
                                stock=item.stock,
                                fitment=match.label() if complete and match else None,
                            )
                        )
                    if page >= result.pages or (
                        not search.cheapest and sum(h.stock > 0 for h in hits) >= 3
                    ):
                        break
                    page += 1
        except (httpx.HTTPError, TimeoutError, ValidationError):
            raise CatalogueUnavailable from None
        if not hits:
            return ChatResponse(reply=messages[2], products=[])
        hits.sort(key=lambda hit: (hit.stock == 0, hit.price_lkr if search.cheapest else 0))
        reply = messages[1] if complete else messages[0]
        if vehicle and not complete:
            reply += " " + messages[3]
        return ChatResponse(reply=reply, products=hits[:3])
