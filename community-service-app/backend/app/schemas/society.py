from datetime import datetime, timezone
from typing import Any, Optional

from pydantic import BaseModel, Field, field_validator

from .base import DBModelMixin


class SocietyBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=160)
    short_name: Optional[str] = None
    address: Optional[str] = None
    area: Optional[str] = None
    city: str = Field(..., min_length=1, max_length=80)
    state: Optional[str] = None
    pincode: Optional[str] = None
    pin_code: Optional[str] = None
    location: Optional[dict[str, Any]] = None
    active: bool = True


class SocietyCreate(SocietyBase):
    pass


class SocietyDB(SocietyBase, DBModelMixin):
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class SocietyJoinRequest(BaseModel):
    block: str = Field(..., min_length=1, max_length=40)
    flat_number: str = Field(..., min_length=1, max_length=40)

    @field_validator("block", "flat_number")
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Field cannot be blank")
        return trimmed


class SocietyMemberDB(DBModelMixin):
    society_id: str
    user_id: str
    block: str
    flat_number: str
    is_coordinator: bool = False
    joined_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
