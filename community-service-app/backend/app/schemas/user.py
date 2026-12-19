from datetime import datetime, timezone
from enum import Enum
from typing import Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from .base import DBModelMixin


class UserRole(str, Enum):
    resident = "resident"
    vendor = "vendor"


class UserStatus(str, Enum):
    active = "active"
    suspended = "suspended"


class UserBase(BaseModel):
    email: EmailStr
    name: str
    role: UserRole = UserRole.resident
    role_selected: bool = False
    picture: Optional[str] = None

    # Resident specific
    society_id: Optional[str] = None
    unit_number: Optional[str] = None
    is_coordinator: bool = False

    # Vendor specific
    phone: Optional[str] = None
    business_name: Optional[str] = None
    city: Optional[str] = None
    team_size: Optional[int] = Field(default=None, ge=1, le=500)
    service_categories: list[str] = Field(default_factory=list)
    service_pincodes: list[str] = Field(default_factory=list)
    is_verified: bool = False
    rating: float = 0.0
    jobs_completed: int = 0

    status: str = UserStatus.active.value


class UserCreate(UserBase):
    pass


class UserRoleSelection(BaseModel):
    role: UserRole


class UserUpdate(BaseModel):
    """Fields an authenticated user may safely update on their own profile."""

    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    picture: Optional[str] = None
    unit_number: Optional[str] = Field(default=None, max_length=64)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=32)
    business_name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    city: Optional[str] = Field(default=None, min_length=1, max_length=80)
    team_size: Optional[int] = Field(default=None, ge=1, le=500)
    service_categories: Optional[list[str]] = None
    service_pincodes: Optional[list[str]] = None

    @field_validator("name", "unit_number", "phone", "business_name", "city")
    @classmethod
    def strip_non_empty_strings(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Field cannot be blank")
        return trimmed

    @field_validator("service_categories", "service_pincodes")
    @classmethod
    def clean_string_lists(cls, items: Optional[list[str]]) -> Optional[list[str]]:
        if items is None:
            return None
        cleaned: list[str] = []
        for entry in items:
            trimmed = entry.strip()
            if trimmed and trimmed not in cleaned:
                cleaned.append(trimmed)
        return cleaned


class UserDB(UserBase, DBModelMixin):
    google_id: Optional[str] = None
    google_sub: Optional[str] = None
    avatar_url: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
