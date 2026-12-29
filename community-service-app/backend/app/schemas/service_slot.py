from datetime import datetime, timezone

from pydantic import BaseModel, Field, model_validator

from .base import DBModelMixin


class ServiceSlotCreate(BaseModel):
    batch_id: str = Field(..., min_length=1, max_length=24)
    starts_at: datetime
    ends_at: datetime
    capacity: int = Field(..., ge=1)

    @model_validator(mode="after")
    def validate_time_window(self) -> "ServiceSlotCreate":
        if self.starts_at.tzinfo is None or self.ends_at.tzinfo is None:
            raise ValueError("Slot timestamps must include a timezone")

        self.starts_at = self.starts_at.astimezone(timezone.utc)
        self.ends_at = self.ends_at.astimezone(timezone.utc)
        if self.starts_at <= datetime.now(timezone.utc):
            raise ValueError("Slot must start in the future")
        if self.ends_at <= self.starts_at:
            raise ValueError("Slot end must be after its start")
        return self


class ServiceSlotDB(DBModelMixin):
    batch_id: str
    vendor_id: str
    starts_at: datetime
    ends_at: datetime
    capacity: int
    reserved_count: int = 0
    available_capacity: int
    is_active: bool = True
    created_at: datetime
