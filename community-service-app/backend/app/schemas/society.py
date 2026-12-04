from pydantic import BaseModel
from typing import Optional
from .base import DBModelMixin

class SocietyBase(BaseModel):
    name: str
    address: str
    city: str
    state: str
    pin_code: str
    location: dict # GeoJSON Point

class SocietyCreate(SocietyBase):
    pass

class SocietyDB(SocietyBase, DBModelMixin):
    pass
