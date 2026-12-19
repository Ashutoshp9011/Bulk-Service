from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_current_active_user
from app.repositories import (
    SocietyMemberRepository,
    UserRepository,
    get_society_member_repo,
    get_user_repo,
)
from app.schemas.user import UserDB, UserRole, UserRoleSelection, UserUpdate

router = APIRouter()

_VENDOR_ONLY_FIELDS = {
    "business_name",
    "city",
    "team_size",
    "service_categories",
    "service_pincodes",
}
_RESIDENT_ONLY_FIELDS = {"unit_number"}


def _split_unit_number(unit_number: str) -> tuple[str, str]:
    cleaned = unit_number.strip()
    for sep in ("-", "·", ","):
        if sep in cleaned:
            parts = [p.strip() for p in cleaned.split(sep, 1)]
            return parts[0], parts[1] or cleaned
    return "", cleaned


@router.get("/me", response_model=UserDB, summary="Get authenticated user's profile")
async def read_current_user_profile(
    current_user: UserDB = Depends(get_current_active_user),
):
    return current_user


@router.patch("/me", response_model=UserDB, summary="Update authenticated user's safe profile fields")
async def update_current_user_profile(
    user_in: UserUpdate,
    current_user: UserDB = Depends(get_current_active_user),
    user_repo: UserRepository = Depends(get_user_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
):
    updates = user_in.model_dump(exclude_unset=True)
    if not updates:
        return current_user

    if current_user.role != UserRole.vendor and any(
        field in updates for field in _VENDOR_ONLY_FIELDS
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only vendors can update vendor business details",
        )

    if current_user.role != UserRole.resident and any(
        field in updates for field in _RESIDENT_ONLY_FIELDS
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only residents can update unit number",
        )

    updates["updated_at"] = datetime.now(timezone.utc)
    updated = await user_repo.update(str(current_user.id), updates)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    if (
        current_user.role == UserRole.resident
        and "unit_number" in updates
        and updates["unit_number"]
        and current_user.society_id
    ):
        block, flat_number = _split_unit_number(updates["unit_number"])
        await member_repo.update_unit_for_user(
            current_user.society_id,
            str(current_user.id),
            block,
            flat_number,
        )

    return UserDB(**updated)


@router.post(
    "/me/role",
    response_model=UserDB,
    summary="Complete initial onboarding role selection (locked once verified or joined a society)",
)
async def select_onboarding_role(
    selection: UserRoleSelection,
    current_user: UserDB = Depends(get_current_active_user),
    user_repo: UserRepository = Depends(get_user_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
):
    if current_user.is_coordinator or current_user.is_verified or current_user.society_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Role cannot be changed after onboarding is finalized",
        )

    memberships = await member_repo.get_by_user(str(current_user.id))
    if memberships:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Role cannot be changed after joining a society",
        )

    updated = await user_repo.set_role_atomic(
        str(current_user.id),
        selection.role.value,
        datetime.now(timezone.utc),
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Role cannot be changed after onboarding is finalized",
        )
    return UserDB(**updated)
