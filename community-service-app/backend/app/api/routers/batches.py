from datetime import datetime, timezone
from typing import List, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import get_current_active_user, require_coordinator, require_resident
from app.repositories import (
    BatchParticipantRepository,
    BatchRepository,
    SocietyRepository,
    get_batch_participant_repo,
    get_batch_repo,
    get_society_repo,
)
from app.schemas.batch import (
    BatchCreate,
    BatchDB,
    BatchJoinRequest,
    BatchParticipantDB,
    BatchStatus,
)
from app.schemas.user import UserDB

router = APIRouter()


@router.get("", response_model=List[BatchDB], summary="List active community batches")
async def get_active_batches(
    society_id: Optional[str] = Query(default=None),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    current_user: UserDB = Depends(get_current_active_user),
):
    if society_id is not None and not ObjectId.is_valid(society_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid society ID",
        )
    batches = await batch_repo.get_active_batches(society_id=society_id)
    return [BatchDB(**b) for b in batches]


@router.post(
    "",
    response_model=BatchDB,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new service batch (coordinators only)",
)
async def create_batch(
    batch_in: BatchCreate,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    society_repo: SocietyRepository = Depends(get_society_repo),
    current_user: UserDB = Depends(require_coordinator),
):
    if not ObjectId.is_valid(batch_in.society_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid society ID",
        )

    society = await society_repo.get_by_id(batch_in.society_id)
    if not society:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Society not found",
        )

    if current_user.society_id and current_user.society_id != batch_in.society_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Coordinators can only create batches for their own society",
        )

    payload = batch_in.model_dump(exclude={"coordinator_id"})
    payload.update(
        {
            "coordinator_id": str(current_user.id),
            "status": BatchStatus.COLLECTING.value,
            "joined_count": 0,
            "total_units": 0,
            "vendors_interested": 0,
            "selected_vendor_id": None,
            "selected_quote_id": None,
            "created_at": datetime.now(timezone.utc),
        }
    )
    new_batch = await batch_repo.create(payload)
    return BatchDB(**new_batch)


@router.get("/{batch_id}", response_model=BatchDB, summary="Get batch details by ID")
async def get_batch(
    batch_id: str,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    current_user: UserDB = Depends(get_current_active_user),
):
    if not ObjectId.is_valid(batch_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid batch ID",
        )
    batch = await batch_repo.get_by_id(batch_id)
    if not batch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Batch not found",
        )
    return BatchDB(**batch)


@router.post(
    "/{batch_id}/join",
    response_model=BatchParticipantDB,
    status_code=status.HTTP_201_CREATED,
    summary="Join an open collecting batch as a resident",
)
async def join_batch(
    batch_id: str,
    join_in: BatchJoinRequest,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(get_batch_participant_repo),
    current_user: UserDB = Depends(require_resident),
):
    if not ObjectId.is_valid(batch_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid batch ID",
        )

    batch = await batch_repo.get_by_id(batch_id)
    if not batch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Batch not found",
        )

    if batch.get("status") != BatchStatus.COLLECTING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Batch is no longer accepting new participants",
        )

    if current_user.society_id and current_user.society_id != batch.get("society_id"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Residents can only join batches in their own society",
        )

    existing = await participant_repo.get_membership(batch_id, str(current_user.id))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Already joined this batch",
        )

    participant = await participant_repo.create(
        {
            "batch_id": batch_id,
            "user_id": str(current_user.id),
            "unit_count": join_in.unit_count,
            "details": join_in.details.strip(),
            "joined_at": datetime.now(timezone.utc),
        }
    )
    await batch_repo.increment_participation(batch_id, join_in.unit_count)
    return BatchParticipantDB(**participant)


@router.get(
    "/{batch_id}/participants",
    response_model=List[BatchParticipantDB],
    summary="List participants for a batch (batch coordinator only)",
)
async def get_batch_participants(
    batch_id: str,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(get_batch_participant_repo),
    current_user: UserDB = Depends(require_coordinator),
):
    if not ObjectId.is_valid(batch_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid batch ID",
        )

    batch = await batch_repo.get_by_id(batch_id)
    if not batch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Batch not found",
        )

    if batch.get("coordinator_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the batch coordinator can view participants",
        )

    participants = await participant_repo.get_by_batch(batch_id)
    return [BatchParticipantDB(**p) for p in participants]
