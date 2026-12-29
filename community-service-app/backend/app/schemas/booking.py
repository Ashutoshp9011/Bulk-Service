from datetime import datetime, timezone
from enum import Enum

from pydantic import BaseModel, Field

from .base import DBModelMixin


class BookingStatus(str, Enum):
    CONFIRMED = "CONFIRMED"
    SCHEDULED = "SCHEDULED"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class BookingConfirmRequest(BaseModel):
    batch_id: str = Field(..., min_length=1, max_length=24)


class BookingScheduleRequest(BaseModel):
    slot_id: str = Field(..., min_length=1, max_length=24)


class BookingDB(DBModelMixin):
    batch_id: str
    society_id: str
    service_name: str
    vendor_id: str
    vendor_business_name: str | None = None
    quote_id: str
    unit_count: int
    unit_label: str | None = None
    unit_price_paise: int
    team_size: int
    completion_days: int
    warranty_days: int
    status: BookingStatus = BookingStatus.CONFIRMED
    slot_id: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    scheduled_at: datetime | None = None
