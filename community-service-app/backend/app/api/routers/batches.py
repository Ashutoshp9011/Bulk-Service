from fastapi import APIRouter, Depends, HTTPException, status
from typing import List

from app.api.deps import get_current_user
from app.repositories import BatchRepository, get_batch_repo
from app.schemas.user import UserDB
from app.schemas.batch import BatchDB, BatchCreate

router = APIRouter()

@router.get("", response_model=List[BatchDB])
async def get_active_batches(
    society_id: str = None,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    current_user: UserDB = Depends(get_current_user)
):
    """Get active community batches"""
    batches = await batch_repo.get_active_batches(society_id)
    return [BatchDB(**b) for b in batches]

@router.post("", response_model=BatchDB)
async def create_batch(
    batch_in: BatchCreate,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    current_user: UserDB = Depends(get_current_user)
):
    """Create a new batch (Coordinators only)"""
    if not current_user.is_coordinator:
        raise HTTPException(status_code=403, detail="Only coordinators can create batches")
        
    new_batch = await batch_repo.create(batch_in.dict())
    return BatchDB(**new_batch)

@router.get("/{batch_id}", response_model=BatchDB)
async def get_batch(
    batch_id: str,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    current_user: UserDB = Depends(get_current_user)
):
    """Get batch details"""
    batch = await batch_repo.get_by_id(batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    return BatchDB(**batch)
