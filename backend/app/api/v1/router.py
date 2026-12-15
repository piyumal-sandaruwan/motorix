from fastapi import APIRouter

from app.api.v1.endpoints import auth, cart, catalog, health, orders, overview, support

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(catalog.router)
api_router.include_router(cart.router)
api_router.include_router(orders.router)
api_router.include_router(overview.router)
api_router.include_router(support.router)
