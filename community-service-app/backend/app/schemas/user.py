from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from enum import Enum
from .base import DBModelMixin

class UserRole(str, Enum):
    resident = "resident"
    vendor = "vendor"

class UserBase(BaseModel):
    email: EmailStr
    name: str
    role: UserRole
    picture: Optional[str] = None
    
    # Resident specific
    society_id: Optional[str] = None
    unit_number: Optional[str] = None
    is_coordinator: bool = False
    
    # Vendor specific
    phone: Optional[str] = None
    service_categories: list[str] = Field(default_factory=list)
    rating: float = 0.0
    jobs_completed: int = 0

class UserCreate(UserBase):
    pass

class UserDB(UserBase, DBModelMixin):
    google_id: str
