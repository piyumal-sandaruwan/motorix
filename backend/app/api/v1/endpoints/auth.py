from fastapi import APIRouter, Depends, status

from app.core.dependencies import get_current_user, get_database
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserResponse
from app.services.auth import login_user, public_user, register_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, database=Depends(get_database)):
    return await register_user(database, payload)


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, database=Depends(get_database)):
    return await login_user(database, payload)


@router.get("/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return public_user(user)
