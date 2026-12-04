from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from datetime import datetime
from app.models.base import PyObjectId
from bson import ObjectId

class VariantBase(BaseModel):
    name: str

class ResidentFieldBase(BaseModel):
    name: str
    type: str # 'counter', 'optional select', etc.
    label: str

class ServiceTemplateBase(BaseModel):
    name: str
    icon: str
    unit_label: str
    variants: List[VariantBase]
    resident_fields: List[ResidentFieldBase]
    reference_market_price_paise: int
    active: bool = True

class ServiceTemplateInDB(ServiceTemplateBase):
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Config:
        populate_by_name = True
        json_encoders = {ObjectId: str}
