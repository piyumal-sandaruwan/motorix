from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from app.core.dependencies import get_current_user, get_database, require_admin
from app.schemas.order import (
    CheckoutQuoteRequest,
    CheckoutQuoteResponse,
    CheckoutRequest,
    OrderResponse,
    OrderStatusUpdate,
)
from app.services.orders import (
    checkout,
    get_customer_order,
    list_all_orders,
    list_customer_orders,
    quote_checkout,
    update_order_status,
)

user_dependency = Depends(get_current_user)
database_dependency = Depends(get_database)
admin_dependency = Depends(require_admin)

router = APIRouter(prefix="/orders", tags=["Orders"])


async def checkout_customer(user: dict = user_dependency):
    if user.get("role") != "customer":
        raise HTTPException(403, "Please sign in with a customer account.")
    return user


customer_dependency = Depends(checkout_customer)


@router.post("/quote", response_model=CheckoutQuoteResponse)
async def checkout_quote(
    payload: CheckoutQuoteRequest,
    user: dict = customer_dependency,
    database=database_dependency,
):
    return await quote_checkout(database, [item.model_dump() for item in payload.items])


@router.post("/checkout", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_checkout(
    payload: CheckoutRequest,
    request: Request,
    user: dict = customer_dependency,
    database=database_dependency,
):
    return await checkout(
        database,
        request.app.state.mongo_client,
        user["_id"],
        payload.shipping_address.model_dump(),
        items=[item.model_dump() for item in payload.cart.items] if payload.cart else None,
        expected_total_lkr=payload.expected_total_lkr,
        request_id=payload.request_id,
    )


@router.get("/mine", response_model=list[OrderResponse])
async def my_orders(user: dict = user_dependency, database=database_dependency):
    return await list_customer_orders(database, user["_id"])


@router.get("/{order_id}", response_model=OrderResponse)
async def order_detail(
    order_id: str,
    user: dict = user_dependency,
    database=database_dependency,
):
    return await get_customer_order(database, user["_id"], order_id)


@router.get("/admin/all", response_model=list[OrderResponse])
async def admin_orders(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=100),
    q: str = Query(default="", max_length=100),
    status: str = Query(default="", pattern=r"^(pending|processing|shipped|delivered)?$"),
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await list_all_orders(database, page, page_size, q, status)


@router.patch("/admin/{order_id}/status", response_model=OrderResponse)
async def admin_update_order_status(
    order_id: str,
    payload: OrderStatusUpdate,
    database=database_dependency,
    _admin: dict = admin_dependency,
):
    return await update_order_status(database, order_id, payload.status)
