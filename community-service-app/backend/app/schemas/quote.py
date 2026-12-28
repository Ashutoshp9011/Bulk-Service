from datetime import datetime, timezone
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator

from .base import DBModelMixin
from .batch import BatchDB


class QuoteStatus(str, Enum):
    PENDING = "PENDING"
    REVISION_REQUESTED = "REVISION_REQUESTED"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"


class QuoteBase(BaseModel):
    batch_id: str = Field(..., min_length=1, max_length=24)
    price_per_unit: float = Field(..., gt=0, allow_inf_nan=False)
    team_size: int = Field(..., ge=1)
    completion_days: int = Field(..., ge=1)
    warranty_days: int = Field(..., ge=0)


class QuoteCreate(QuoteBase):
    pass


class QuoteUpdate(BaseModel):
    price_per_unit: Optional[float] = Field(
        default=None, gt=0, allow_inf_nan=False
    )
    team_size: Optional[int] = Field(default=None, ge=1)
    completion_days: Optional[int] = Field(default=None, ge=1)
    warranty_days: Optional[int] = Field(default=None, ge=0)


class QuoteReviseRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)

    @field_validator("message")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("message cannot be blank")
        return trimmed


class QuoteDB(QuoteBase, DBModelMixin):
    vendor_id: str
    status: QuoteStatus = QuoteStatus.PENDING
    revision_message: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class VendorQuoteWithBatch(BaseModel):
    quote: QuoteDB
    batch: Optional[BatchDB] = None


class VendorQuotePage(BaseModel):
    items: List[VendorQuoteWithBatch]
    total: int
    skip: int
    limit: int
    has_more: bool
