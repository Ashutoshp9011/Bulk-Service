from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import require_resident, require_society_member
from app.repositories import (
    BookingRepository,
    SocietyMemberRepository,
    get_booking_repo,
    get_society_member_repo,
)
from app.schemas.savings import SavingsSummaryResponse
from app.schemas.user import UserDB
from app.services.savings import summarize_savings

router = APIRouter(prefix="/savings")


@router.get(
    "/me",
    response_model=SavingsSummaryResponse,
    summary="Calculate total realized savings across the authenticated resident's completed bookings",
)
async def get_my_savings(
    booking_repo: BookingRepository = Depends(get_booking_repo),
    current_user: UserDB = Depends(require_resident),
):
    completed = await booking_repo.get_completed_by_resident(str(current_user.id))
    return summarize_savings(scope="resident", completed_bookings=completed)


@router.get(
    "/society",
    response_model=SavingsSummaryResponse,
    summary="Calculate total realized savings across completed bookings in the resident's society",
)
async def get_society_savings(
    booking_repo: BookingRepository = Depends(get_booking_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    current_user: UserDB = Depends(require_resident),
):
    if not current_user.society_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Resident must belong to a society first",
        )
    await require_society_member(current_user, current_user.society_id, member_repo)
    completed = await booking_repo.get_completed_by_society(current_user.society_id)
    return summarize_savings(
        scope="society",
        society_id=current_user.society_id,
        completed_bookings=completed,
    )
