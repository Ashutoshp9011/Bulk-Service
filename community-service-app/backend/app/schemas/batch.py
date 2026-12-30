from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field, field_validator

from .base import DBModelMixin


class BatchStatus(str, Enum):
    COLLECTING = "COLLECTING"
    BIDDING = "BIDDING"
    VENDOR_SELECTED = "VENDOR_SELECTED"
    SCHEDULING = "SCHEDULING"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class BatchBase(BaseModel):
    service_name: str = Field(..., min_length=1, max_length=120)
    service_template_id: Optional[str] = Field(default=None, max_length=24)
    variant_name: Optional[str] = Field(default=None, max_length=120)
    society_id: str = Field(..., min_length=1, max_length=24)
    target_count: int = Field(..., ge=1)
    expected_rate_range: str = Field(..., min_length=1, max_length=80)
    typical_individual_price: str = Field(..., min_length=1, max_length=80)
    join_deadline: datetime
    service_window: str = Field(..., min_length=1, max_length=120)

    @field_validator("service_name", "expected_rate_range", "typical_individual_price", "service_window")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Field cannot be blank")
        return trimmed


class BatchCreate(BatchBase):
    pass


class BatchUpdate(BaseModel):
    join_deadline: Optional[datetime] = None
    service_window: Optional[str] = Field(default=None, min_length=1, max_length=120)

    @field_validator("service_window")
    @classmethod
    def strip_window(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("service_window cannot be blank")
        return trimmed


class BatchCancelRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=300)


class BatchDB(BatchBase, DBModelMixin):
    coordinator_id: str
    status: BatchStatus = BatchStatus.COLLECTING
    joined_count: int = 0
    total_units: int = 0
    vendors_interested: int = 0
    selected_vendor_id: Optional[str] = None
    selected_quote_id: Optional[str] = None
    is_joined: bool = False
    cancelled_reason: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = None


class BatchJoinRequest(BaseModel):
    unit_count: int = Field(..., ge=1, le=50)
    details: str = Field(default="", max_length=500)


class BatchParticipantDB(DBModelMixin):
    batch_id: str
    user_id: str
    unit_label: Optional[str] = None
    unit_count: int
    details: str = ""
    joined_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
