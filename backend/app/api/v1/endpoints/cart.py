from fastapi import APIRouter, Depends, status

from app.core.dependencies import get_current_user, get_database
from app.schemas.cart import CartItemRequest, CartQuantityUpdate, CartResponse
from app.services.cart import add_cart_item, get_cart, remove_cart_item, update_cart_item

router = APIRouter(prefix="/cart", tags=["Cart"])


@router.get("", response_model=CartResponse)
async def read_cart(user: dict = Depends(get_current_user), database=Depends(get_database)):
    return await get_cart(database, user["_id"])


@router.post("/items", response_model=CartResponse, status_code=status.HTTP_200_OK)
async def add_item(
    payload: CartItemRequest,
    user: dict = Depends(get_current_user),
    database=Depends(get_database),
):
    return await add_cart_item(database, user["_id"], payload.product_id, payload.quantity)


@router.put("/items/{product_id}", response_model=CartResponse)
async def update_item(
    product_id: str,
    payload: CartQuantityUpdate,
    user: dict = Depends(get_current_user),
    database=Depends(get_database),
):
    return await update_cart_item(database, user["_id"], product_id, payload.quantity)


@router.delete("/items/{product_id}", response_model=CartResponse)
async def remove_item(
    product_id: str,
    user: dict = Depends(get_current_user),
    database=Depends(get_database),
):
    return await remove_cart_item(database, user["_id"], product_id)
