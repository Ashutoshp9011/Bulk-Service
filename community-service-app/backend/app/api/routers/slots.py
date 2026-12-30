from datetime import datetime, timezone
from typing import List

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import (
    get_current_active_user,
    require_society_member,
    require_verified_vendor,
)
from app.repositories import (
    BatchParticipantRepository,
    BatchRepository,
    ServiceSlotRepository,
    SocietyMemberRepository,
    get_batch_participant_repo,
    get_batch_repo,
    get_service_slot_repo,
    get_society_member_repo,
)
from app.schemas.batch import BatchStatus
from app.schemas.service_slot import ServiceSlotCreate, ServiceSlotDB
from app.schemas.user import UserDB, UserRole

router = APIRouter(prefix="/slots")


def _with_availability(slot: dict) -> ServiceSlotDB:
    return ServiceSlotDB(
        **slot,
        available_capacity=max(0, slot["capacity"] - slot.get("reserved_count", 0)),
    )


@router.post(
    "",
    response_model=ServiceSlotDB,
    status_code=status.HTTP_201_CREATED,
    summary="Create a capacity-limited service slot for an awarded batch",
)
async def create_service_slot(
    slot_in: ServiceSlotCreate,
    slot_repo: ServiceSlotRepository = Depends(get_service_slot_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    current_user: UserDB = Depends(require_verified_vendor),
):
    if not ObjectId.is_valid(slot_in.batch_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid batch ID",
        )

    batch = await batch_repo.get_by_id(slot_in.batch_id)
    if not batch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Batch not found",
        )
    if batch.get("selected_vendor_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the selected vendor can create slots for this batch",
        )
    if batch.get("status") != BatchStatus.VENDOR_SELECTED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Slots can only be created for a batch awaiting scheduling",
        )

    now = datetime.now(timezone.utc)
    created = await slot_repo.create(
        {
            **slot_in.model_dump(),
            "vendor_id": str(current_user.id),
            "reserved_count": 0,
            "is_active": True,
            "created_at": now,
        }
    )
    return _with_availability(created)


@router.get(
    "",
    response_model=List[ServiceSlotDB],
    summary="List slots for a batch the caller is allowed to access",
)
async def list_service_slots(
    batch_id: str = Query(..., min_length=1, max_length=24),
    slot_repo: ServiceSlotRepository = Depends(get_service_slot_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(
        get_batch_participant_repo
    ),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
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

    if current_user.role == UserRole.vendor:
        if not current_user.is_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Verified vendor status required",
            )
        if batch.get("selected_vendor_id") != str(current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the selected vendor can view slots for this batch",
            )
    elif current_user.role == UserRole.resident:
        membership = await require_society_member(
            current_user, batch.get("society_id", ""), member_repo
        )
        is_participant = await participant_repo.get_membership(
            batch_id, str(current_user.id)
        )
        if not membership.get("is_coordinator") and not is_participant:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Batch participation required to view service slots",
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Resident or selected vendor access required",
        )

    slots = await slot_repo.get_by_batch(batch_id, active_only=True)
    return [_with_availability(slot) for slot in slots]
