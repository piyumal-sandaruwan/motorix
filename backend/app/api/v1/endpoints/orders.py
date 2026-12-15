from fastapi import APIRouter, Depends, Request, status

from app.core.dependencies import get_current_user, get_database, require_admin
from app.schemas.order import CheckoutRequest, OrderResponse, OrderStatusUpdate
from app.services.orders import (
    checkout,
    get_customer_order,
    list_all_orders,
    list_customer_orders,
    update_order_status,
)

router = APIRouter(prefix="/orders", tags=["Orders"])


@router.post("/checkout", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_checkout(
    payload: CheckoutRequest,
    request: Request,
    user: dict = Depends(get_current_user),
    database=Depends(get_database),
):
    return await checkout(
        database,
        request.app.state.mongo_client,
        user["_id"],
        payload.shipping_address.model_dump(),
    )


@router.get("/mine", response_model=list[OrderResponse])
async def my_orders(user: dict = Depends(get_current_user), database=Depends(get_database)):
    return await list_customer_orders(database, user["_id"])


@router.get("/{order_id}", response_model=OrderResponse)
async def order_detail(
    order_id: str,
    user: dict = Depends(get_current_user),
    database=Depends(get_database),
):
    return await get_customer_order(database, user["_id"], order_id)


@router.get("/admin/all", response_model=list[OrderResponse])
async def admin_orders(
    database=Depends(get_database),
    _admin: dict = Depends(require_admin),
):
    return await list_all_orders(database)


@router.patch("/admin/{order_id}/status", response_model=OrderResponse)
async def admin_update_order_status(
    order_id: str,
    payload: OrderStatusUpdate,
    database=Depends(get_database),
    _admin: dict = Depends(require_admin),
):
    return await update_order_status(database, order_id, payload.status)
