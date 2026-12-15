from pydantic import Field

from app.schemas.common import APIModel


class Fitment(APIModel):
    make: str = Field(min_length=1, max_length=60)
    model: str = Field(min_length=1, max_length=80)
    year: int = Field(ge=1950, le=2100)
    engine: str | None = Field(default=None, max_length=80)
    chassis_code: str | None = Field(default=None, max_length=80)


class ProductCreate(APIModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str = Field(min_length=2, max_length=180, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    sku: str = Field(min_length=2, max_length=60)
    part_number: str = Field(min_length=2, max_length=80)
    description: str = Field(min_length=5, max_length=5000)
    category_slug: str = Field(min_length=2, max_length=80)
    brand: str = Field(min_length=1, max_length=100)
    price_lkr: int = Field(gt=0)
    stock: int = Field(ge=0)
    images: list[str] = Field(default_factory=list, max_length=10)
    fitments: list[Fitment] = Field(default_factory=list, max_length=100)
    active: bool = True


class ProductUpdate(APIModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, min_length=5, max_length=5000)
    category_slug: str | None = Field(default=None, min_length=2, max_length=80)
    brand: str | None = Field(default=None, min_length=1, max_length=100)
    price_lkr: int | None = Field(default=None, gt=0)
    stock: int | None = Field(default=None, ge=0)
    images: list[str] | None = Field(default=None, max_length=10)
    fitments: list[Fitment] | None = Field(default=None, max_length=100)
    active: bool | None = None


class ProductResponse(APIModel):
    id: str
    name: str
    slug: str
    sku: str
    part_number: str
    description: str
    category_slug: str
    brand: str
    price_lkr: int
    stock: int
    images: list[str]
    fitments: list[Fitment]
    active: bool


class CategoryResponse(APIModel):
    id: str
    name: str
    slug: str
    description: str = ""
    image: str | None = None


class VehicleResponse(APIModel):
    id: str
    make: str
    model: str
    year: int
    engine: str | None = None
    chassis_code: str | None = None


class CategoryEdit(APIModel):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=500)
    image: str | None = Field(default=None, max_length=500)


class CategoryCreate(CategoryEdit):
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


class VehicleCreate(APIModel):
    make: str = Field(min_length=1, max_length=60)
    model: str = Field(min_length=1, max_length=80)
    year: int = Field(ge=1950, le=2100)
    engine: str | None = Field(default=None, max_length=80)
    chassis_code: str | None = Field(default=None, max_length=80)
