from fastapi import APIRouter, Depends, HTTPException
from typing import List
from app.database.client import get_db
from app.models.service_template import ServiceTemplateInDB
from app.models.user import UserInDB
from app.api.dependencies import get_current_active_user
from bson import ObjectId

router = APIRouter()

@router.get("/", response_model=List[ServiceTemplateInDB])
async def get_service_templates(db = Depends(get_db)):
    # Open to any logged in user (or even public if needed, but let's keep it simple)
    # We can fetch active templates
    cursor = db.service_templates.find({"active": True})
    templates = await cursor.to_list(length=100)
    return [ServiceTemplateInDB(**t) for t in templates]

@router.get("/{template_id}", response_model=ServiceTemplateInDB)
async def get_service_template(template_id: str, db = Depends(get_db)):
    if not ObjectId.is_valid(template_id):
        raise HTTPException(status_code=400, detail="Invalid template ID")
        
    template = await db.service_templates.find_one({"_id": ObjectId(template_id)})
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
        
    return ServiceTemplateInDB(**template)
