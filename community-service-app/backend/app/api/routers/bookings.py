from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import List

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.api.deps import (
    get_current_active_user,
    require_resident,
    require_society_member,
)
from app.repositories import (
    BatchParticipantRepository,
    BatchRepository,
    BookingRepository,
    QuoteRepository,
    ServiceSlotRepository,
    SocietyMemberRepository,
    UserRepository,
    get_batch_participant_repo,
    get_batch_repo,
    get_booking_repo,
    get_quote_repo,
    get_service_slot_repo,
    get_society_member_repo,
    get_user_repo,
)
from app.schemas.batch import BatchStatus
from app.schemas.booking import (
    BookingConfirmRequest,
    BookingDB,
    BookingScheduleRequest,
    BookingStatus,
)
from app.schemas.user import UserDB, UserRole

router = APIRouter(prefix="/bookings")


def _price_to_paise(price_per_unit: float) -> int:
    return int(
        (Decimal(str(price_per_unit)) * 100).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
    )


@router.post(
    "",
    response_model=BookingDB,
    status_code=status.HTTP_201_CREATED,
    summary="Confirm the selected vendor and price for a joined batch",
)
async def confirm_booking(
    booking_in: BookingConfirmRequest,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(
        get_batch_participant_repo
    ),
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    user_repo: UserRepository = Depends(get_user_repo),
    current_user: UserDB = Depends(require_resident),
):
    if not ObjectId.is_valid(booking_in.batch_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid batch ID",
        )

    batch = await batch_repo.get_by_id(booking_in.batch_id)
    if not batch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Batch not found",
        )
    membership = await require_society_member(
        current_user, batch.get("society_id", ""), member_repo
    )
    participant = await participant_repo.get_membership(
        booking_in.batch_id, str(current_user.id)
    )
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only batch participants can confirm the selected deal",
        )
    if batch.get("status") not in (
        BatchStatus.VENDOR_SELECTED.value,
        BatchStatus.SCHEDULING.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The batch does not have a selected vendor to confirm",
        )
    existing_booking = await booking_repo.get_by_batch_and_resident(
        booking_in.batch_id, str(current_user.id)
    )
    if existing_booking:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A booking has already been confirmed for this batch",
        )

    quote_id = str(batch.get("selected_quote_id") or "")
    if not ObjectId.is_valid(quote_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The selected vendor quotation is unavailable",
        )
    quote = await quote_repo.get_by_id(quote_id)
    if (
        not quote
        or quote.get("status") != "ACCEPTED"
        or quote.get("vendor_id") != batch.get("selected_vendor_id")
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The selected vendor quotation is unavailable",
        )

    vendor = await user_repo.get_by_id(quote["vendor_id"])
    now = datetime.now(timezone.utc)
    booking_data = {
        "batch_id": booking_in.batch_id,
        "society_id": batch["society_id"],
        "service_name": batch["service_name"],
        "resident_user_id": str(current_user.id),
        "vendor_id": quote["vendor_id"],
        "vendor_business_name": vendor.get("business_name") if vendor else None,
        "quote_id": quote_id,
        "unit_count": participant["unit_count"],
        "unit_label": (
            f"{membership['block']}-{membership['flat_number']}"
            if membership.get("block") and membership.get("flat_number")
            else None
        ),
        "unit_price_paise": _price_to_paise(quote["price_per_unit"]),
        "team_size": quote["team_size"],
        "completion_days": quote["completion_days"],
        "warranty_days": quote["warranty_days"],
        "status": BookingStatus.CONFIRMED.value,
        "slot_id": None,
        "created_at": now,
        "updated_at": now,
        "scheduled_at": None,
    }
    try:
        created = await booking_repo.create(booking_data)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A booking has already been confirmed for this batch",
        ) from None
    return BookingDB(**created)


@router.post(
    "/{booking_id}/schedule",
    response_model=BookingDB,
    summary="Reserve an available service slot for a confirmed booking",
)
async def schedule_booking(
    booking_id: str,
    schedule_in: BookingScheduleRequest,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    slot_repo: ServiceSlotRepository = Depends(get_service_slot_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    current_user: UserDB = Depends(require_resident),
):
    if not ObjectId.is_valid(booking_id) or not ObjectId.is_valid(
        schedule_in.slot_id
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid booking or slot ID",
        )
    booking = await booking_repo.get_by_id(booking_id)
    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )
    if booking.get("resident_user_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Residents can only schedule their own bookings",
        )
    await require_society_member(
        current_user, booking.get("society_id", ""), member_repo
    )
    if booking.get("status") != BookingStatus.CONFIRMED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only confirmed bookings can be scheduled",
        )

    batch = await batch_repo.get_by_id(booking["batch_id"])
    if (
        not batch
        or batch.get("status")
        not in (BatchStatus.VENDOR_SELECTED.value, BatchStatus.SCHEDULING.value)
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The batch is no longer accepting scheduled bookings",
        )

    reserved_slot = await slot_repo.reserve_capacity(
        schedule_in.slot_id,
        batch_id=booking["batch_id"],
        vendor_id=booking["vendor_id"],
        now=datetime.now(timezone.utc),
    )
    if not reserved_slot:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The selected slot is unavailable or full",
        )

    reservation_committed = False
    try:
        if batch.get("status") == BatchStatus.VENDOR_SELECTED.value:
            transitioned = await batch_repo.transition_status(
                booking["batch_id"],
                allowed_statuses=[BatchStatus.VENDOR_SELECTED.value],
                new_status=BatchStatus.SCHEDULING.value,
            )
            if not transitioned:
                latest_batch = await batch_repo.get_by_id(booking["batch_id"])
                if (
                    not latest_batch
                    or latest_batch.get("status") != BatchStatus.SCHEDULING.value
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="The batch is no longer accepting scheduled bookings",
                    )

        updated = await booking_repo.schedule(
            booking_id,
            resident_user_id=str(current_user.id),
            slot_id=schedule_in.slot_id,
            scheduled_at=datetime.now(timezone.utc),
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Booking has already been scheduled",
            )
        reservation_committed = True
        return BookingDB(**updated)
    finally:
        if not reservation_committed:
            released = await slot_repo.release_capacity(
                schedule_in.slot_id, batch_id=booking["batch_id"]
            )
            if not released:
                raise RuntimeError("Failed to release an uncommitted slot reservation")


@router.get(
    "",
    response_model=List[BookingDB],
    summary="List bookings for the authenticated resident or verified vendor",
)
async def list_bookings(
    booking_repo: BookingRepository = Depends(get_booking_repo),
    current_user: UserDB = Depends(get_current_active_user),
):
    if current_user.role == UserRole.resident:
        bookings = await booking_repo.get_by_resident(str(current_user.id))
    elif current_user.role == UserRole.vendor and current_user.is_verified:
        bookings = await booking_repo.get_by_vendor(str(current_user.id))
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Resident or verified vendor access required",
        )
    return [BookingDB(**booking) for booking in bookings]


@router.get(
    "/{booking_id}",
    response_model=BookingDB,
    summary="Get a booking owned by the resident or assigned vendor",
)
async def get_booking(
    booking_id: str,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    current_user: UserDB = Depends(get_current_active_user),
):
    if not ObjectId.is_valid(booking_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid booking ID",
        )
    booking = await booking_repo.get_by_id(booking_id)
    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )
    is_resident_owner = (
        current_user.role == UserRole.resident
        and booking.get("resident_user_id") == str(current_user.id)
    )
    is_assigned_vendor = (
        current_user.role == UserRole.vendor
        and current_user.is_verified
        and booking.get("vendor_id") == str(current_user.id)
    )
    if not (is_resident_owner or is_assigned_vendor):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Booking access denied",
        )
    return BookingDB(**booking)
