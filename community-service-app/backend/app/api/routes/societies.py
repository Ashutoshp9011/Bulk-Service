from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List
from app.database.client import get_db
from app.models.society import SocietyInDB, SocietyMemberInDB
from app.models.user import UserInDB
from app.api.dependencies import get_current_active_user
from bson import ObjectId

router = APIRouter()

@router.get("/search", response_model=List[SocietyInDB])
async def search_societies(q: str = Query(..., min_length=2), db = Depends(get_db)):
    # Basic text search or regex search
    # For MVP, we can use a case-insensitive regex search on name or area
    query = {
        "$or": [
            {"name": {"$regex": q, "$options": "i"}},
            {"area": {"$regex": q, "$options": "i"}},
            {"pincode": {"$regex": q, "$options": "i"}}
        ],
        "active": True
    }
    cursor = db.societies.find(query).limit(20)
    societies = await cursor.to_list(length=20)
    return [SocietyInDB(**s) for s in societies]

@router.get("/me", response_model=List[SocietyMemberInDB])
async def get_my_societies(current_user: UserInDB = Depends(get_current_active_user), db = Depends(get_db)):
    cursor = db.society_members.find({"user_id": ObjectId(current_user.id)})
    memberships = await cursor.to_list(length=100)
    return [SocietyMemberInDB(**m) for m in memberships]

@router.post("/{society_id}/join")
async def join_society(
    society_id: str, 
    block: str, 
    flat_number: str, 
    current_user: UserInDB = Depends(get_current_active_user), 
    db = Depends(get_db)
):
    if not ObjectId.is_valid(society_id):
        raise HTTPException(status_code=400, detail="Invalid society ID")
        
    society = await db.societies.find_one({"_id": ObjectId(society_id)})
    if not society:
        raise HTTPException(status_code=404, detail="Society not found")
        
    # Check if already joined
    existing = await db.society_members.find_one({
        "society_id": ObjectId(society_id),
        "user_id": ObjectId(current_user.id)
    })
    
    if existing:
        raise HTTPException(status_code=400, detail="Already a member of this society")
        
    new_member = {
        "society_id": ObjectId(society_id),
        "user_id": ObjectId(current_user.id),
        "block": block,
        "flat_number": flat_number,
        "is_coordinator": False # Assigned manually via script for MVP
    }
    
    await db.society_members.insert_one(new_member)
    return {"status": "joined"}
