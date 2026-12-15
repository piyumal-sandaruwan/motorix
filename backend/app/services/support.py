from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException

from app.core.object_id import parse_object_id


async def create_ticket(database, user_id: ObjectId, payload) -> dict:
    now = datetime.now(timezone.utc)
    document = {
        "user_id": user_id,
        "subject": payload.subject,
        "message": payload.message,
        "category": payload.category,
        "status": "open",
        "created_at": now,
        "updated_at": now,
    }
    result = await database.support_tickets.insert_one(document)
    return {
        "id": str(result.inserted_id),
        "subject": document["subject"],
        "message": document["message"],
        "category": document["category"],
        "status": document["status"],
        "created_at": now.isoformat(),
    }


async def list_customer_tickets(database, user_id: ObjectId) -> list[dict]:
    cursor = database.support_tickets.find({"user_id": user_id}).sort("created_at", -1).limit(50)
    return [
        {
            "id": str(item["_id"]),
            "subject": item["subject"],
            "message": item["message"],
            "category": item["category"],
            "status": item["status"],
            "created_at": item["created_at"].isoformat(),
        }
        async for item in cursor
    ]


async def list_all_tickets(database) -> list[dict]:
    cursor = database.support_tickets.find({}).sort("created_at", -1).limit(100)
    return [
        {
            "id": str(item["_id"]),
            "user_id": str(item["user_id"]),
            "subject": item["subject"],
            "message": item["message"],
            "category": item["category"],
            "status": item["status"],
            "created_at": item["created_at"].isoformat(),
        }
        async for item in cursor
    ]


async def update_ticket_status(database, ticket_id: str, status_value: str) -> dict:
    ticket_object_id = parse_object_id(ticket_id)
    result = await database.support_tickets.update_one(
        {"_id": ticket_object_id},
        {"$set": {"status": status_value, "updated_at": datetime.now(timezone.utc)}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Support ticket not found.")
    item = await database.support_tickets.find_one({"_id": ticket_object_id})
    return {
        "id": str(item["_id"]),
        "user_id": str(item["user_id"]),
        "subject": item["subject"],
        "message": item["message"],
        "category": item["category"],
        "status": item["status"],
        "created_at": item["created_at"].isoformat(),
    }
