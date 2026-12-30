from datetime import datetime, timezone
from typing import List, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.errors import DuplicateKeyError

from app.api.deps import (
    get_current_active_user,
    require_coordinator,
    require_resident,
    require_society_coordinator,
    require_society_member,
)
from app.repositories import (
    AuditLogRepository,
    BatchParticipantRepository,
    BatchRepository,
    ServiceTemplateRepository,
    SocietyMemberRepository,
    SocietyRepository,
    get_audit_log_repo,
    get_batch_participant_repo,
    get_batch_repo,
    get_service_template_repo,
    get_society_member_repo,
    get_society_repo,
)
from app.schemas.batch import (
    BatchCancelRequest,
    BatchCreate,
    BatchDB,
    BatchJoinRequest,
    BatchParticipantDB,
    BatchStatus,
    BatchUpdate,
)
from app.schemas.user import UserDB, UserRole

router = APIRouter()


def _ensure_aware_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@router.get("", response_model=List[BatchDB], summary="List active community batches")
async def get_active_batches(
    society_id: Optional[str] = Query(default=None),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(get_batch_participant_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    society_repo: SocietyRepository = Depends(get_society_repo),
    template_repo: ServiceTemplateRepository = Depends(get_service_template_repo),
    current_user: UserDB = Depends(get_current_active_user),
):
    if society_id is not None and not ObjectId.is_valid(society_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid society ID",
        )

    effective_society_id = society_id
    if current_user.role == UserRole.vendor:
        if not current_user.is_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Verified vendor status required",
            )
    elif current_user.role == UserRole.resident:
        if society_id is not None and society_id != current_user.society_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot view batches from another society",
            )
        if not current_user.society_id:
            return []
        effective_society_id = current_user.society_id
        await require_society_member(
            current_user, effective_society_id, member_repo
        )

    batches = await batch_repo.get_active_batches(society_id=effective_society_id)
    if current_user.role == UserRole.vendor:
        vendor_id = str(current_user.id)
        categories = {
            category.strip().casefold()
            for category in current_user.service_categories
            if category.strip()
        }
        pincodes = {
            pincode.strip()
            for pincode in current_user.service_pincodes
            if pincode.strip()
        }
        assigned_batches = [
            batch for batch in batches if batch.get("selected_vendor_id") == vendor_id
        ]
        candidate_batches = [
            batch
            for batch in batches
            if batch.get("status")
            in (BatchStatus.COLLECTING.value, BatchStatus.BIDDING.value)
        ]
        society_ids = list(
            {batch.get("society_id", "") for batch in candidate_batches}
        )
        societies = await society_repo.get_by_ids(society_ids)
        template_ids = list(
            {
                batch.get("service_template_id", "")
                for batch in candidate_batches
                if batch.get("service_template_id")
            }
        )
        templates = await template_repo.get_by_ids(template_ids)

        matched_batches = []
        if categories and pincodes:
            for batch in candidate_batches:
                society = societies.get(str(batch.get("society_id", "")))
                if not society:
                    continue
                pincode = (society.get("pincode") or society.get("pin_code") or "").strip()
                if pincode not in pincodes:
                    continue
                service_names = {str(batch.get("service_name", "")).strip().casefold()}
                template_id = batch.get("service_template_id")
                if template_id:
                    template = templates.get(str(template_id))
                    if template and template.get("name"):
                        service_names.add(str(template["name"]).strip().casefold())
                if categories.intersection(service_names):
                    matched_batches.append(batch)
        batches = assigned_batches + matched_batches
    joined_ids: set[str] = set()
    if current_user.role == UserRole.resident and batches:
        joined_ids = await participant_repo.get_joined_batch_ids(
            [str(b["_id"]) for b in batches], str(current_user.id)
        )

    return [BatchDB(**b, is_joined=str(b["_id"]) in joined_ids) for b in batches]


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
    template_repo: ServiceTemplateRepository = Depends(get_service_template_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
    current_user: UserDB = Depends(require_coordinator),
):
    if not ObjectId.is_valid(batch_in.society_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid society ID",
        )

    await require_society_coordinator(
        current_user, batch_in.society_id, member_repo
    )

    society = await society_repo.get_by_id(batch_in.society_id)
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

    now = datetime.now(timezone.utc)
    if _ensure_aware_utc(batch_in.join_deadline) <= now:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="join_deadline must be in the future",
        )

    if batch_in.service_template_id:
        if not ObjectId.is_valid(batch_in.service_template_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid service_template_id",
            )
        template = await template_repo.get_by_id(batch_in.service_template_id)
        if not template or template.get("active", True) is False:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active service template not found",
            )

    payload = batch_in.model_dump()
    payload.update(
        {
            "coordinator_id": str(current_user.id),
            "status": BatchStatus.COLLECTING.value,
            "joined_count": 0,
            "total_units": 0,
            "vendors_interested": 0,
            "selected_vendor_id": None,
            "selected_quote_id": None,
            "created_at": now,
            "updated_at": now,
        }
    )
    new_batch = await batch_repo.create(payload)
    await audit_repo.record(
        actor_id=str(current_user.id),
        action="batch.created",
        entity_type="batch",
        entity_id=str(new_batch["_id"]),
        society_id=batch_in.society_id,
        details={"service_name": batch_in.service_name, "target_count": batch_in.target_count},
    )
    return BatchDB(**new_batch, is_joined=False)


@router.get("/{batch_id}", response_model=BatchDB, summary="Get batch details by ID")
async def get_batch(
    batch_id: str,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(get_batch_participant_repo),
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

    if current_user.role == UserRole.vendor and not current_user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Verified vendor status required",
        )

    if current_user.role == UserRole.vendor:
        if (
            batch.get("status")
            not in (BatchStatus.COLLECTING.value, BatchStatus.BIDDING.value)
            and batch.get("selected_vendor_id") != str(current_user.id)
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Vendor cannot access this batch",
            )
    else:
        await require_society_member(
            current_user, batch.get("society_id", ""), member_repo
        )
    is_joined = False
    if current_user.role == UserRole.resident:
        is_joined = bool(
            await participant_repo.get_membership(batch_id, str(current_user.id))
        )
    return BatchDB(**batch, is_joined=is_joined)


@router.post(
    "/{batch_id}/join",
    response_model=BatchParticipantDB,
    status_code=status.HTTP_201_CREATED,
    summary="Join an open collecting batch as a resident of the same society",
)
async def join_batch(
    batch_id: str,
    join_in: BatchJoinRequest,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(get_batch_participant_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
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

    await require_society_member(current_user, batch.get("society_id", ""), member_repo)

    if batch.get("status") != BatchStatus.COLLECTING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Batch is no longer accepting new participants",
        )

    now = datetime.now(timezone.utc)
    if _ensure_aware_utc(batch["join_deadline"]) <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Batch joining deadline has passed",
        )

    user_id = str(current_user.id)
    existing = await participant_repo.get_membership(batch_id, user_id)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Already joined this batch",
        )

    try:
        participant = await participant_repo.create(
            {
                "batch_id": batch_id,
                "user_id": user_id,
                "unit_count": join_in.unit_count,
                "details": join_in.details.strip(),
                "joined_at": now,
            }
        )
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Already joined this batch",
        ) from None

    updated_batch = await batch_repo.increment_participation(batch_id, join_in.unit_count)
    if not updated_batch:
        await participant_repo.delete_membership(batch_id, user_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Batch is no longer accepting new participants",
        )

    await audit_repo.record(
        actor_id=user_id,
        action="batch.joined",
        entity_type="batch",
        entity_id=batch_id,
        society_id=batch.get("society_id"),
        details={"unit_count": join_in.unit_count},
    )
    return BatchParticipantDB(**participant, unit_label=current_user.unit_number)


@router.delete(
    "/{batch_id}/join",
    status_code=status.HTTP_200_OK,
    response_model=BatchDB,
    summary="Leave a collecting batch before bidding opens",
)
async def leave_batch(
    batch_id: str,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(get_batch_participant_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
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

    await require_society_member(current_user, batch.get("society_id", ""), member_repo)

    if batch.get("status") != BatchStatus.COLLECTING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot leave batch after bidding has opened",
        )

    user_id = str(current_user.id)
    removed = await participant_repo.delete_membership(batch_id, user_id)
    if not removed:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="You have not joined this batch",
        )

    updated_batch = await batch_repo.decrement_participation(
        batch_id, int(removed.get("unit_count", 0))
    )
    await audit_repo.record(
        actor_id=user_id,
        action="batch.left",
        entity_type="batch",
        entity_id=batch_id,
        society_id=batch.get("society_id"),
        details={"unit_count": removed.get("unit_count", 0)},
    )
    return BatchDB(**(updated_batch or batch), is_joined=False)


@router.get(
    "/{batch_id}/participants",
    response_model=List[BatchParticipantDB],
    summary="List participants for a batch (batch coordinator only)",
)
async def get_batch_participants(
    batch_id: str,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    participant_repo: BatchParticipantRepository = Depends(get_batch_participant_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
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

    await require_society_coordinator(
        current_user, batch.get("society_id", ""), member_repo
    )

    participants = await participant_repo.get_by_batch(batch_id)
    members = await member_repo.get_by_society(batch["society_id"])
    unit_by_user = {
        str(m["user_id"]): f"{m['block']}-{m['flat_number']}"
        for m in members
        if m.get("user_id") and m.get("block") and m.get("flat_number")
    }
    return [
        BatchParticipantDB(**p, unit_label=unit_by_user.get(str(p.get("user_id"))))
        for p in participants
    ]


@router.post(
    "/{batch_id}/open-bidding",
    response_model=BatchDB,
    summary="Transition batch from COLLECTING to BIDDING (batch coordinator only)",
)
async def open_batch_bidding(
    batch_id: str,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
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

    await require_society_coordinator(
        current_user, batch.get("society_id", ""), member_repo
    )

    updated = await batch_repo.transition_status(
        batch_id,
        allowed_statuses=[BatchStatus.COLLECTING.value],
        new_status=BatchStatus.BIDDING.value,
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only collecting batches can be transitioned to bidding",
        )

    await audit_repo.record(
        actor_id=str(current_user.id),
        action="batch.bidding_opened",
        entity_type="batch",
        entity_id=batch_id,
        society_id=batch.get("society_id"),
    )
    return BatchDB(**updated)


@router.patch(
    "/{batch_id}",
    response_model=BatchDB,
    summary="Update join deadline or service window (batch coordinator only)",
)
async def update_batch(
    batch_id: str,
    batch_in: BatchUpdate,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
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

    await require_society_coordinator(
        current_user, batch.get("society_id", ""), member_repo
    )

    if batch.get("status") not in (BatchStatus.COLLECTING.value, BatchStatus.BIDDING.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot edit batch after vendor selection or closure",
        )

    updates = batch_in.model_dump(exclude_unset=True)
    if not updates:
        return BatchDB(**batch)

    now = datetime.now(timezone.utc)
    if "join_deadline" in updates and _ensure_aware_utc(updates["join_deadline"]) <= now:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="join_deadline must be in the future",
        )

    updates["updated_at"] = now
    updated = await batch_repo.update(batch_id, updates)
    await audit_repo.record(
        actor_id=str(current_user.id),
        action="batch.updated",
        entity_type="batch",
        entity_id=batch_id,
        society_id=batch.get("society_id"),
        details={k: str(v) for k, v in updates.items() if k != "updated_at"},
    )
    return BatchDB(**updated)


@router.post(
    "/{batch_id}/cancel",
    response_model=BatchDB,
    summary="Cancel a non-completed batch (batch coordinator only)",
)
async def cancel_batch(
    batch_id: str,
    cancel_in: Optional[BatchCancelRequest] = None,
    batch_repo: BatchRepository = Depends(get_batch_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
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

    await require_society_coordinator(
        current_user, batch.get("society_id", ""), member_repo
    )

    reason = cancel_in.reason.strip() if cancel_in and cancel_in.reason else None
    updated = await batch_repo.transition_status(
        batch_id,
        allowed_statuses=[
            BatchStatus.COLLECTING.value,
            BatchStatus.BIDDING.value,
            BatchStatus.VENDOR_SELECTED.value,
        ],
        new_status=BatchStatus.CANCELLED.value,
        extra_set={"cancelled_reason": reason} if reason else None,
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Completed or already cancelled batches cannot be cancelled",
        )

    await audit_repo.record(
        actor_id=str(current_user.id),
        action="batch.cancelled",
        entity_type="batch",
        entity_id=batch_id,
        society_id=batch.get("society_id"),
        details={"reason": reason} if reason else {},
    )
    return BatchDB(**updated)
