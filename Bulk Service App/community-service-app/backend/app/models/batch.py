from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from app.models.base import PyObjectId
from bson import ObjectId

class BatchBase(BaseModel):
    society_id: PyObjectId
    service_template_id: PyObjectId
    service_name_snapshot: str
    service_variant: str
    unit_label: str
    coordinator_user_id: PyObjectId
    status: str = "DRAFT" # DRAFT, COLLECTING, BIDDING, VENDOR_SELECTED, SCHEDULING, IN_PROGRESS, COMPLETED, CANCELLED
    minimum_participants: int
    participant_count: int = 0
    total_units: int = 0
    join_deadline: datetime
    service_start_date: datetime
    service_end_date: datetime
    quote_deadline: Optional[datetime] = None
    
    selected_vendor_id: Optional[PyObjectId] = None
    selected_quote_id: Optional[PyObjectId] = None
    selected_unit_price_paise: Optional[int] = None
    reference_market_price_paise: int
    
    confirmed_count: int = 0
    completed_count: int = 0

class BatchInDB(BatchBase):
    id: PyObjectId = Field(default_factory=PyObjectId, alias="_id")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        json_encoders = {ObjectId: str}
