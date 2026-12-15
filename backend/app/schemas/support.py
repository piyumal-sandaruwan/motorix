from pydantic import Field

from app.schemas.common import APIModel


class SupportTicketCreate(APIModel):
    subject: str = Field(min_length=4, max_length=160)
    message: str = Field(min_length=10, max_length=5000)
    category: str = Field(default="general", pattern=r"^(general|order|product|fitment|return|warranty)$")


class SupportTicketResponse(APIModel):
    id: str
    subject: str
    message: str
    category: str
    status: str
    created_at: str
