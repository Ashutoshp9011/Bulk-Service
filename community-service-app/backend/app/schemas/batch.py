from pydantic import BaseModel, Field
from typing import Optional
from enum import Enum
from datetime import datetime
from .base import DBModelMixin

class BatchStatus(str, Enum):
    COLLECTING = "COLLECTING"
    VENDOR_SELECTED = "VENDOR_SELECTED"
    COMPLETED = "COMPLETED"

class BatchBase(BaseModel):
    service_name: str
    society_id: str
    target_count: int
    expected_rate_range: str
    typical_individual_price: str
    join_deadline: datetime
    service_window: str
    coordinator_id: str

class BatchCreate(BatchBase):
    pass

class BatchDB(BatchBase, DBModelMixin):
    status: BatchStatus = BatchStatus.COLLECTING
    joined_count: int = 0
    total_units: int = 0
    vendors_interested: int = 0
    selected_vendor_id: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

class BatchParticipant(BaseModel):
    batch_id: str
    user_id: str
    unit_count: int
    details: str
    joined_at: datetime = Field(default_factory=datetime.utcnow)
