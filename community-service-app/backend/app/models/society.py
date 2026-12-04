from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from app.models.base import PyObjectId
from bson import ObjectId

class SocietyBase(BaseModel):
    name: str
    short_name: str
    city: str
    area: str
    pincode: str
    active: bool = True

class SocietyInDB(SocietyBase):
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        json_encoders = {ObjectId: str}

class SocietyMemberBase(BaseModel):
    society_id: PyObjectId
    user_id: PyObjectId
    block: str
    flat_number: str
    is_coordinator: bool = False

class SocietyMemberInDB(SocietyMemberBase):
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    joined_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        json_encoders = {ObjectId: str}
