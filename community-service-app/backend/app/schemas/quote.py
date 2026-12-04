from pydantic import BaseModel, Field
from typing import Optional
from enum import Enum
from datetime import datetime
from .base import DBModelMixin

class QuoteStatus(str, Enum):
    PENDING = "PENDING"
    REVISION_REQUESTED = "REVISION_REQUESTED"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"

class QuoteBase(BaseModel):
    batch_id: str
    vendor_id: str
    price_per_unit: float
    team_size: int
    completion_days: int
    warranty_days: int

class QuoteCreate(QuoteBase):
    pass

class QuoteDB(QuoteBase, DBModelMixin):
    status: QuoteStatus = QuoteStatus.PENDING
    revision_message: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
