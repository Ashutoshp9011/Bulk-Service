from datetime import datetime, timezone
from typing import List

from pydantic import BaseModel, Field

from .base import DBModelMixin


class VariantItem(BaseModel):
    name: str


class ResidentFieldItem(BaseModel):
    name: str
    type: str
    label: str


class ServiceTemplateBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    icon: str
    unit_label: str
    variants: List[VariantItem] = Field(default_factory=list)
    resident_fields: List[ResidentFieldItem] = Field(default_factory=list)
    reference_market_price_paise: int = Field(..., ge=0)
    active: bool = True


class ServiceTemplateCreate(ServiceTemplateBase):
    pass


class ServiceTemplateDB(ServiceTemplateBase, DBModelMixin):
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
