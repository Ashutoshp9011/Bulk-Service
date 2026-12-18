from datetime import datetime, timezone
from typing import List

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import get_current_active_user, require_resident
from app.repositories import (
    SocietyMemberRepository,
    SocietyRepository,
    UserRepository,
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
    summary="Join a residential society as a resident",
)
async def join_society(
    society_id: str,
    join_in: SocietyJoinRequest,
    current_user: UserDB = Depends(require_resident),
    society_repo: SocietyRepository = Depends(get_society_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    user_repo: UserRepository = Depends(get_user_repo),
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

    existing = await member_repo.get_membership(society_id, str(current_user.id))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Already a member of this society",
        )

    now = datetime.now(timezone.utc)
    membership = await member_repo.create(
        {
            "society_id": society_id,
            "user_id": str(current_user.id),
            "block": join_in.block.strip(),
            "flat_number": join_in.flat_number.strip(),
            "is_coordinator": False,
            "joined_at": now,
        }
    )

    unit_label = f"{join_in.block.strip()}-{join_in.flat_number.strip()}"
    await user_repo.update(
        str(current_user.id),
        {
            "society_id": society_id,
            "unit_number": unit_label,
            "updated_at": now,
        },
    )

    return SocietyMemberDB(**membership)
