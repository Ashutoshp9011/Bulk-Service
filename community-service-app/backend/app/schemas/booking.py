from datetime import datetime, timezone
from enum import Enum
from typing import Optional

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


class BookingCompleteRequest(BaseModel):
    otp: str = Field(..., pattern=r"^\d{6}$")


class BookingOtpGenerateResponse(BaseModel):
    booking_id: str
    otp: str
    expires_at: datetime
    attempts_remaining: int
    regenerated: bool


class BookingDB(DBModelMixin):
    batch_id: str
    society_id: str
    service_name: str
    vendor_id: str
    vendor_business_name: Optional[str] = None
    quote_id: str
    unit_count: int
    unit_label: Optional[str] = None
    unit_price_paise: int
    reference_unit_price_paise: Optional[int] = None
    team_size: int
    completion_days: int
    warranty_days: int
    status: BookingStatus = BookingStatus.CONFIRMED
    slot_id: Optional[str] = None
    has_active_otp: bool = False
    otp_expires_at: Optional[datetime] = None
    otp_attempts_remaining: int = 0
    has_rating: bool = False
    savings_available: Optional[bool] = None
    savings_paise: Optional[int] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    scheduled_at: Optional[datetime] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
