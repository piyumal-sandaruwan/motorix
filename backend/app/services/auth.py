from datetime import datetime, timezone

from fastapi import HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.core.config import settings
from app.core.security import create_access_token, hash_password, verify_password
from app.schemas.auth import LoginRequest, RegisterRequest


def public_user(user: dict) -> dict:
    return {
        "id": str(user["_id"]),
        "full_name": user["full_name"],
        "email": user["email"],
        "role": user["role"],
        "is_active": user["is_active"],
    }


async def register_user(database, payload: RegisterRequest) -> dict:
    email = str(payload.email).lower()
    document = {
        "full_name": payload.full_name,
        "email": email,
        "password_hash": hash_password(payload.password),
        "role": "customer",
        "is_active": True,
        "created_at": datetime.now(timezone.utc),
    }
    try:
        result = await database.users.insert_one(document)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc

    document["_id"] = result.inserted_id
    return issue_token(document)


async def login_user(database, payload: LoginRequest) -> dict:
    user = await database.users.find_one({"email": str(payload.email).lower()})
    if (
        user is None
        or not user.get("is_active", False)
        or not verify_password(payload.password, user["password_hash"])
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return issue_token(user)


def issue_token(user: dict) -> dict:
    return {
        "access_token": create_access_token(str(user["_id"]), user["role"]),
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "user": public_user(user),
    }
