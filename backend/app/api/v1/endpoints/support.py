from fastapi import APIRouter, Depends, status
from pydantic import Field

from app.core.dependencies import get_current_user, get_database, require_admin
from app.schemas.common import APIModel
from app.schemas.support import SupportTicketCreate, SupportTicketResponse
from app.services.support import (
    create_ticket,
    list_all_tickets,
    list_customer_tickets,
    update_ticket_status,
)

router = APIRouter(prefix="/support", tags=["Customer Support"])


class TicketStatusUpdate(APIModel):
    status: str = Field(pattern=r"^(open|in_progress|resolved|closed)$")


@router.post("/tickets", response_model=SupportTicketResponse, status_code=status.HTTP_201_CREATED)
async def submit_ticket(
    payload: SupportTicketCreate,
    user: dict = Depends(get_current_user),
    database=Depends(get_database),
):
    return await create_ticket(database, user["_id"], payload)


@router.get("/tickets/mine", response_model=list[SupportTicketResponse])
async def my_tickets(user: dict = Depends(get_current_user), database=Depends(get_database)):
    return await list_customer_tickets(database, user["_id"])


@router.get("/admin/tickets")
async def admin_tickets(
    database=Depends(get_database),
    _admin: dict = Depends(require_admin),
):
    return await list_all_tickets(database)


@router.patch("/admin/tickets/{ticket_id}/status")
async def admin_update_ticket(
    ticket_id: str,
    payload: TicketStatusUpdate,
    database=Depends(get_database),
    _admin: dict = Depends(require_admin),
):
    return await update_ticket_status(database, ticket_id, payload.status)
