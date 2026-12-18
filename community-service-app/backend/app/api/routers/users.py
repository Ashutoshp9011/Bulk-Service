from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_current_active_user
from app.repositories import UserRepository, get_user_repo
from app.schemas.user import UserDB, UserUpdate

router = APIRouter()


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
):
    updates = user_in.model_dump(exclude_unset=True)
    if not updates:
        return current_user

    updates["updated_at"] = datetime.now(timezone.utc)
    updated = await user_repo.update(str(current_user.id), updates)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    return UserDB(**updated)
