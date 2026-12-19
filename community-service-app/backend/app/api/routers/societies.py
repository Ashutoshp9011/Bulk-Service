from datetime import datetime, timezone
from typing import List

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.errors import DuplicateKeyError

from app.api.deps import get_current_active_user, require_resident
from app.repositories import (
    AuditLogRepository,
    SocietyMemberRepository,
    SocietyRepository,
    UserRepository,
    get_audit_log_repo,
    get_society_member_repo,
    get_society_repo,
    get_user_repo,
)
from app.schemas.society import SocietyDB, SocietyJoinRequest, SocietyMemberDB
from app.schemas.user import UserDB

router = APIRouter()


@router.get("", response_model=List[SocietyDB], summary="List active residential societies")
async def list_societies(
    limit: int = Query(default=50, ge=1, le=100),
    society_repo: SocietyRepository = Depends(get_society_repo),
):
    societies = await society_repo.list_active(limit=limit)
    return [SocietyDB(**s) for s in societies]


@router.get("/search", response_model=List[SocietyDB], summary="Search active societies by name, area, city, or pincode")
async def search_societies(
    q: str = Query(..., min_length=2, max_length=100),
    society_repo: SocietyRepository = Depends(get_society_repo),
):
    societies = await society_repo.search(q)
    return [SocietyDB(**s) for s in societies]


@router.get("/me", response_model=List[SocietyMemberDB], summary="Get current user's society memberships")
async def get_my_societies(
    current_user: UserDB = Depends(get_current_active_user),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
):
    memberships = await member_repo.get_by_user(str(current_user.id))
    return [SocietyMemberDB(**m) for m in memberships]


@router.get("/{society_id}", response_model=SocietyDB, summary="Get society details by ID")
async def get_society(
    society_id: str,
    society_repo: SocietyRepository = Depends(get_society_repo),
):
    if not ObjectId.is_valid(society_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid society ID",
        )
    society = await society_repo.get_by_id(society_id)
    if not society:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Society not found",
        )
    return SocietyDB(**society)


@router.post(
    "/{society_id}/join",
    response_model=SocietyMemberDB,
    status_code=status.HTTP_201_CREATED,
    summary="Join a residential society as a resident (one active society per resident)",
)
async def join_society(
    society_id: str,
    join_in: SocietyJoinRequest,
    current_user: UserDB = Depends(require_resident),
    society_repo: SocietyRepository = Depends(get_society_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    user_repo: UserRepository = Depends(get_user_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
):
    if not ObjectId.is_valid(society_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid society ID",
        )

    society = await society_repo.get_by_id(society_id)
    if not society:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Society not found",
        )
    if society.get("active", True) is False:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Society is not active",
        )

    user_id = str(current_user.id)
    existing_memberships = await member_repo.get_by_user(user_id)
    if any(m.get("society_id") == society_id for m in existing_memberships):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Already a member of this society",
        )
    if existing_memberships or (current_user.society_id and current_user.society_id != society_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Resident already belongs to another society",
        )

    now = datetime.now(timezone.utc)
    block = join_in.block.strip()
    flat_number = join_in.flat_number.strip()
    try:
        membership = await member_repo.create(
            {
                "society_id": society_id,
                "user_id": user_id,
                "block": block,
                "flat_number": flat_number,
                "is_coordinator": False,
                "joined_at": now,
            }
        )
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Already a member of this society",
        ) from None

    unit_label = f"{block}-{flat_number}"
    await user_repo.update(
        user_id,
        {
            "society_id": society_id,
            "unit_number": unit_label,
            "role_selected": True,
            "updated_at": now,
        },
    )
    await audit_repo.record(
        actor_id=user_id,
        action="society.joined",
        entity_type="society_member",
        entity_id=str(membership["_id"]),
        society_id=society_id,
        details={"unit_label": unit_label},
    )

    return SocietyMemberDB(**membership)
