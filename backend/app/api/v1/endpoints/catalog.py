from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.api.v1.endpoints.images import router as image_router
from app.core.dependencies import get_database, require_admin
from app.schemas.catalog import (
    CategoryCreate,
    CategoryEdit,
    CategoryResponse,
    ProductCreate,
    ProductResponse,
    ProductUpdate,
    VehicleCreate,
    VehicleResponse,
)
from app.services.catalog import (
    create_category,
    create_product,
    create_vehicle,
    get_product,
    list_categories,
    list_products,
    list_vehicles,
    product_suggestions,
    update_catalog_entry,
    update_product,
)

database_dependency = Depends(get_database)
admin_dependency = Depends(require_admin)
router = APIRouter(tags=["Catalogue"])
router.include_router(image_router)


@router.get("/categories", response_model=list[CategoryResponse])
async def categories(database=database_dependency):
    return await list_categories(database)


@router.get("/vehicles", response_model=list[VehicleResponse])
async def vehicles(
    make: str | None = Query(default=None, max_length=60),
    database=database_dependency,
):
    return await list_vehicles(database, make)


@router.get("/products")
async def products(
    sku: Annotated[list[str] | None, Query(max_length=100)] = None,
    q: str | None = Query(default=None, max_length=100),
    category: str | None = Query(default=None, max_length=80),
    make: str | None = Query(default=None, max_length=60),
    model: str | None = Query(default=None, max_length=80),
    year: int | None = Query(default=None, ge=1950, le=2100),
    engine: str | None = Query(default=None, max_length=80),
    chassis_code: str | None = Query(default=None, max_length=80),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    database=database_dependency,
):
    return await list_products(
        database,
        skus=sku,
        q=q,
        category=category,
        make=make,
        model=model,
        year=year,
        engine=engine,
        chassis_code=chassis_code,
        page=page,
        page_size=page_size,
    )


@router.get("/products/{product_id}", response_model=ProductResponse)
async def product_detail(product_id: str, database=database_dependency):
    return await get_product(database, product_id)


@router.get("/products/{product_id}/suggestions")
async def suggestions(product_id: str, database=database_dependency):
    return await product_suggestions(database, product_id)


@router.post(
    "/admin/products",
    response_model=ProductResponse,
    status_code=status.HTTP_201_CREATED,
)
async def admin_create_product(
    payload: ProductCreate,
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await create_product(database, payload)


@router.patch("/admin/products/{product_id}", response_model=ProductResponse)
async def admin_update_product(
    product_id: str,
    payload: ProductUpdate,
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await update_product(database, product_id, payload)


@router.post(
    "/admin/categories", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED
)
async def admin_create_category(
    payload: CategoryCreate,
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await create_category(database, payload)


@router.post("/admin/vehicles", response_model=VehicleResponse, status_code=status.HTTP_201_CREATED)
async def admin_create_vehicle(
    payload: VehicleCreate,
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await create_vehicle(database, payload)


@router.get("/admin/products")
async def admin_products(
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await list_products(database, q=q, page=page, page_size=page_size, include_inactive=True)


@router.put("/admin/categories/{category_id}", response_model=CategoryResponse)
async def admin_edit_category(
    category_id: str,
    payload: CategoryEdit,
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await update_catalog_entry(
        database.categories, category_id, payload.model_dump(), "Category"
    )


@router.put("/admin/vehicles/{vehicle_id}", response_model=VehicleResponse)
async def admin_edit_vehicle(
    vehicle_id: str,
    payload: VehicleCreate,
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await update_catalog_entry(
        database.vehicles, vehicle_id, payload.model_dump(), "Vehicle"
    )
