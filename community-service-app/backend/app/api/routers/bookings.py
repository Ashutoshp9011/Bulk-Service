from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import hmac
import secrets
from typing import Any, Dict, List

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.api.deps import (
    get_current_active_user,
    require_resident,
    require_society_member,
    require_verified_vendor,
)
from app.repositories import (
    AuditLogRepository,
    BatchParticipantRepository,
    BatchRepository,
    BookingRepository,
    QuoteRepository,
    ReviewRepository,
    ServiceSlotRepository,
    ServiceTemplateRepository,
    SocietyMemberRepository,
    UserRepository,
    get_audit_log_repo,
    get_batch_participant_repo,
    get_batch_repo,
    get_booking_repo,
    get_quote_repo,
    get_review_repo,
    get_service_slot_repo,
    get_service_template_repo,
    get_society_member_repo,
    get_user_repo,
)
from app.schemas.batch import BatchStatus
from app.schemas.booking import (
    BookingCompleteRequest,
    BookingConfirmRequest,
    BookingDB,
    BookingOtpGenerateResponse,
    BookingScheduleRequest,
    BookingStatus,
)
from app.schemas.review import ReviewCreateRequest, ReviewDB
from app.schemas.savings import BookingSavingsResponse
from app.schemas.user import UserDB, UserRole
from app.services.savings import (
    build_booking_savings_response,
    compute_booking_savings,
    parse_reliable_price_to_paise,
)

router = APIRouter(prefix="/bookings")

OTP_EXPIRY_MINUTES = 10
OTP_MAX_ATTEMPTS = 5


def _ensure_aware_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _hash_otp(salt: str, otp: str) -> str:
    return hashlib.sha256(f"{salt}:{otp}".encode("utf-8")).hexdigest()


def _serialize_booking(doc: Dict[str, Any]) -> BookingDB:
    now = datetime.now(timezone.utc)
    expires_at = doc.get("otp_expires_at")
    if isinstance(expires_at, datetime):
        expires_at = _ensure_aware_utc(expires_at)

    attempts = int(doc.get("otp_attempts") or 0)
    has_unconsumed_otp = bool(doc.get("otp_hash")) and doc.get("otp_used_at") is None
    has_active_otp = (
        has_unconsumed_otp
        and expires_at is not None
        and expires_at > now
        and attempts < OTP_MAX_ATTEMPTS
    )
    attempts_remaining = max(0, OTP_MAX_ATTEMPTS - attempts) if has_unconsumed_otp else 0

    savings_available: bool | None = None
    savings_paise: int | None = None
    if doc.get("status") == BookingStatus.COMPLETED.value:
        savings_available, savings_paise, _ = compute_booking_savings(doc)

    payload = {
        **doc,
        "has_active_otp": has_active_otp,
        "otp_expires_at": expires_at,
        "otp_attempts_remaining": attempts_remaining,
        "savings_available": savings_available,
        "savings_paise": savings_paise,
    }
    return BookingDB(**payload)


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
    template_repo: ServiceTemplateRepository = Depends(get_service_template_repo),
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
    reference_unit_price_paise: int | None = None
    template_id = str(batch.get("service_template_id") or "")
    if ObjectId.is_valid(template_id):
        template = await template_repo.get_by_id(template_id)
        if template:
            tpl_price = template.get("reference_market_price_paise")
            if isinstance(tpl_price, int) and not isinstance(tpl_price, bool) and tpl_price > 0:
                reference_unit_price_paise = tpl_price

    if reference_unit_price_paise is None:
        reference_unit_price_paise = parse_reliable_price_to_paise(
            batch.get("typical_individual_price")
        )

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
        "reference_unit_price_paise": reference_unit_price_paise,
        "team_size": quote["team_size"],
        "completion_days": quote["completion_days"],
        "warranty_days": quote["warranty_days"],
        "status": BookingStatus.CONFIRMED.value,
        "slot_id": None,
        "otp_attempts": 0,
        "has_rating": False,
        "created_at": now,
        "updated_at": now,
        "scheduled_at": None,
        "started_at": None,
        "completed_at": None,
    }
    try:
        created = await booking_repo.create(booking_data)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A booking has already been confirmed for this batch",
        ) from None
    return _serialize_booking(created)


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
        return _serialize_booking(updated)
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
    return [_serialize_booking(booking) for booking in bookings]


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
    return _serialize_booking(booking)


@router.post(
    "/{booking_id}/start",
    response_model=BookingDB,
    summary="Mark a scheduled booking as in progress (assigned verified vendor only)",
)
async def start_booking(
    booking_id: str,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    current_user: UserDB = Depends(require_verified_vendor),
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
    if booking.get("vendor_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the assigned vendor can start this job",
        )
    if booking.get("status") != BookingStatus.SCHEDULED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only scheduled bookings can be marked in progress",
        )

    now = datetime.now(timezone.utc)
    updated = await booking_repo.start_service(booking_id, str(current_user.id), now)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking could not be started",
        )

    await batch_repo.transition_status(
        booking["batch_id"],
        allowed_statuses=[BatchStatus.VENDOR_SELECTED.value, BatchStatus.SCHEDULING.value],
        new_status=BatchStatus.IN_PROGRESS.value,
    )
    return _serialize_booking(updated)


@router.post(
    "/{booking_id}/completion-otp",
    response_model=BookingOtpGenerateResponse,
    summary="Generate or regenerate a 6-digit completion OTP for a scheduled booking (owning resident only)",
)
async def generate_completion_otp(
    booking_id: str,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
    current_user: UserDB = Depends(require_resident),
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
    if booking.get("resident_user_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the booking resident can generate a completion OTP",
        )
    if booking.get("status") not in (
        BookingStatus.SCHEDULED.value,
        BookingStatus.IN_PROGRESS.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Completion OTP can only be generated for scheduled or in-progress bookings",
        )

    regenerated = bool(booking.get("otp_hash")) and booking.get("otp_used_at") is None
    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    otp_salt = secrets.token_hex(16)
    otp_hash = _hash_otp(otp_salt, otp_code)
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=OTP_EXPIRY_MINUTES)

    updated = await booking_repo.set_completion_otp(
        booking_id=booking_id,
        resident_user_id=str(current_user.id),
        otp_hash=otp_hash,
        otp_salt=otp_salt,
        generated_at=now,
        expires_at=expires_at,
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking is no longer eligible for completion OTP generation",
        )

    await audit_repo.record(
        actor_id=str(current_user.id),
        action="booking.otp_regenerated" if regenerated else "booking.otp_generated",
        entity_type="booking",
        entity_id=booking_id,
        society_id=booking.get("society_id"),
    )
    return BookingOtpGenerateResponse(
        booking_id=booking_id,
        otp=otp_code,
        expires_at=expires_at,
        attempts_remaining=OTP_MAX_ATTEMPTS,
        regenerated=regenerated,
    )


@router.post(
    "/{booking_id}/complete",
    response_model=BookingDB,
    summary="Verify resident 6-digit completion OTP on-site and complete job (assigned verified vendor only)",
)
async def complete_booking_with_otp(
    booking_id: str,
    body: BookingCompleteRequest,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    user_repo: UserRepository = Depends(get_user_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
    current_user: UserDB = Depends(require_verified_vendor),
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
    if booking.get("vendor_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the assigned vendor can verify the completion OTP",
        )
    if booking.get("status") == BookingStatus.COMPLETED.value or booking.get("otp_used_at") is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking has already been completed",
        )
    if booking.get("status") not in (
        BookingStatus.SCHEDULED.value,
        BookingStatus.IN_PROGRESS.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only scheduled or in-progress bookings can be completed",
        )

    stored_hash = booking.get("otp_hash")
    stored_salt = booking.get("otp_salt")
    raw_expiry = booking.get("otp_expires_at")
    if not stored_hash or not stored_salt or not raw_expiry:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Resident has not generated a completion OTP yet",
        )

    now = datetime.now(timezone.utc)
    if _ensure_aware_utc(raw_expiry) <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Completion OTP has expired. Ask the resident to regenerate a new code.",
        )

    if int(booking.get("otp_attempts") or 0) >= OTP_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum OTP attempts reached. Ask the resident to regenerate a new code.",
        )

    candidate_hash = _hash_otp(str(stored_salt), body.otp)
    if not hmac.compare_digest(candidate_hash, str(stored_hash)):
        updated_attempt = await booking_repo.increment_otp_attempts(
            booking_id=booking_id,
            vendor_id=str(current_user.id),
            now=now,
            max_attempts=OTP_MAX_ATTEMPTS,
        )
        new_attempts = (
            int(updated_attempt.get("otp_attempts") or OTP_MAX_ATTEMPTS)
            if updated_attempt
            else OTP_MAX_ATTEMPTS
        )
        remaining = max(0, OTP_MAX_ATTEMPTS - new_attempts)
        if remaining == 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Maximum OTP attempts reached. Ask the resident to regenerate a new code.",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid completion OTP. {remaining} attempts remaining.",
        )

    completed = await booking_repo.complete_with_otp(
        booking_id=booking_id,
        vendor_id=str(current_user.id),
        expected_otp_hash=candidate_hash,
        now=now,
        max_attempts=OTP_MAX_ATTEMPTS,
    )
    if not completed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Completion OTP has already been used, expired, or superseded",
        )

    await user_repo.increment_jobs_completed(str(current_user.id))
    batch = await batch_repo.get_by_id(booking["batch_id"])
    if batch and int(batch.get("joined_count") or 0) > 0:
        completed_for_batch = await booking_repo.count_completed_for_batch(booking["batch_id"])
        if completed_for_batch >= int(batch["joined_count"]):
            await batch_repo.transition_status(
                booking["batch_id"],
                allowed_statuses=[
                    BatchStatus.VENDOR_SELECTED.value,
                    BatchStatus.SCHEDULING.value,
                    BatchStatus.IN_PROGRESS.value,
                ],
                new_status=BatchStatus.COMPLETED.value,
            )

    await audit_repo.record(
        actor_id=str(current_user.id),
        action="booking.completed",
        entity_type="booking",
        entity_id=booking_id,
        society_id=booking.get("society_id"),
    )
    return _serialize_booking(completed)


@router.get(
    "/{booking_id}/savings",
    response_model=BookingSavingsResponse,
    summary="Get realized savings breakdown for a single booking",
)
async def get_booking_savings(
    booking_id: str,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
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
    is_society_coordinator = False
    if current_user.role == UserRole.resident and current_user.is_coordinator:
        membership = await member_repo.get_membership(
            booking.get("society_id", ""), str(current_user.id)
        )
        is_society_coordinator = bool(membership and membership.get("is_coordinator"))

    if not (is_resident_owner or is_assigned_vendor or is_society_coordinator):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Booking savings access denied",
        )
    return build_booking_savings_response(booking)


@router.post(
    "/{booking_id}/rating",
    response_model=ReviewDB,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a rating and review for a completed booking (owning resident only)",
)
async def create_booking_rating(
    booking_id: str,
    review_in: ReviewCreateRequest,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    review_repo: ReviewRepository = Depends(get_review_repo),
    user_repo: UserRepository = Depends(get_user_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
    current_user: UserDB = Depends(require_resident),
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
    if booking.get("resident_user_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the booking resident can submit a review",
        )
    if booking.get("status") != BookingStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only completed bookings can be rated",
        )

    existing = await review_repo.get_by_booking(booking_id)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking has already been rated",
        )

    now = datetime.now(timezone.utc)
    payload = {
        "booking_id": booking_id,
        "batch_id": booking["batch_id"],
        "society_id": booking["society_id"],
        "vendor_id": booking["vendor_id"],
        "resident_user_id": str(current_user.id),
        "rating": review_in.rating,
        "tags": review_in.tags,
        "comment": review_in.comment,
        "created_at": now,
    }
    try:
        created = await review_repo.create(payload)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking has already been rated",
        ) from None

    await booking_repo.mark_rated(booking_id)
    avg_rating, _ = await review_repo.get_vendor_rating_stats(booking["vendor_id"])
    await user_repo.update_vendor_rating(booking["vendor_id"], avg_rating)
    await audit_repo.record(
        actor_id=str(current_user.id),
        action="booking.rated",
        entity_type="review",
        entity_id=str(created["_id"]),
        society_id=booking.get("society_id"),
        details={"booking_id": booking_id, "rating": review_in.rating},
    )
    return ReviewDB(**created)


@router.get(
    "/{booking_id}/rating",
    response_model=ReviewDB,
    summary="Get the review submitted for a booking",
)
async def get_booking_rating(
    booking_id: str,
    booking_repo: BookingRepository = Depends(get_booking_repo),
    review_repo: ReviewRepository = Depends(get_review_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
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
    is_society_coordinator = False
    if current_user.role == UserRole.resident and current_user.is_coordinator:
        membership = await member_repo.get_membership(
            booking.get("society_id", ""), str(current_user.id)
        )
        is_society_coordinator = bool(membership and membership.get("is_coordinator"))

    if not (is_resident_owner or is_assigned_vendor or is_society_coordinator):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Booking rating access denied",
        )

    review = await review_repo.get_by_booking(booking_id)
    if not review:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No review found for this booking",
        )
    return ReviewDB(**review)
