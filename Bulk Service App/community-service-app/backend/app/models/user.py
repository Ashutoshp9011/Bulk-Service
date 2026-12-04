from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime
from bson import ObjectId
from app.models.base import PyObjectId

class UserBase(BaseModel):
    google_sub: str
    email: EmailStr
    name: str
    avatar_url: Optional[str] = None
    role: str = "resident" # "resident" or "vendor"
    status: str = "active"

class UserCreate(UserBase):
    pass

class UserInDB(UserBase):
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        json_encoders = {ObjectId: str}
