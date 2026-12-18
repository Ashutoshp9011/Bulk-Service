from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field

from .base import DBModelMixin


class BatchStatus(str, Enum):
    COLLECTING = "COLLECTING"
    BIDDING = "BIDDING"
    VENDOR_SELECTED = "VENDOR_SELECTED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class BatchBase(BaseModel):
    service_name: str = Field(..., min_length=1, max_length=120)
    society_id: str = Field(..., min_length=1)
    target_count: int = Field(..., ge=1)
    expected_rate_range: str = Field(..., min_length=1)
    typical_individual_price: str = Field(..., min_length=1)
    join_deadline: datetime
    service_window: str = Field(..., min_length=1)


class BatchCreate(BatchBase):
    coordinator_id: Optional[str] = None


class BatchDB(BatchBase, DBModelMixin):
    coordinator_id: str
    status: BatchStatus = BatchStatus.COLLECTING
    joined_count: int = 0
    total_units: int = 0
    vendors_interested: int = 0
    selected_vendor_id: Optional[str] = None
    selected_quote_id: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class BatchJoinRequest(BaseModel):
    unit_count: int = Field(..., ge=1, le=50)
    details: str = Field(default="", max_length=500)


class BatchParticipantDB(DBModelMixin):
    batch_id: str
    user_id: str
    unit_count: int
    details: str = ""
    joined_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
