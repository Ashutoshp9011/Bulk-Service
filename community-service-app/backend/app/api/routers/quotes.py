import asyncio
from datetime import datetime, timezone
from typing import List, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.errors import DuplicateKeyError

from app.api.deps import (
    get_current_active_user,
    require_coordinator,
    require_society_coordinator,
    require_society_member,
    require_verified_vendor,
)
from app.repositories import (
    AuditLogRepository,
    BatchRepository,
    QuoteRepository,
    SocietyMemberRepository,
    get_audit_log_repo,
    get_batch_repo,
    get_quote_repo,
    get_society_member_repo,
)
from app.schemas.batch import BatchDB, BatchStatus
from app.schemas.quote import (
    QuoteCreate,
    QuoteDB,
    QuoteReviseRequest,
    QuoteStatus,
    QuoteUpdate,
    VendorQuotePage,
    VendorQuoteWithBatch,
)
from app.schemas.user import UserDB, UserRole

router = APIRouter()


@router.post(
    "",
    response_model=QuoteDB,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a vendor quotation for a batch (verified vendors only)",
)
async def submit_quote(
    quote_in: QuoteCreate,
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
    current_user: UserDB = Depends(require_verified_vendor),
):
    if not ObjectId.is_valid(quote_in.batch_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid batch ID",
        )

    batch = await batch_repo.get_by_id(quote_in.batch_id)
    if not batch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Batch not found",
        )

    if batch.get("status") not in (
        BatchStatus.COLLECTING.value,
        BatchStatus.BIDDING.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Batch is not accepting quotations",
        )

    vendor_id = str(current_user.id)
    existing = await quote_repo.get_by_batch_and_vendor(quote_in.batch_id, vendor_id)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vendor has already submitted a quotation for this batch",
        )

    now = datetime.now(timezone.utc)
    payload = quote_in.model_dump()
    payload.update(
        {
            "vendor_id": vendor_id,
            "status": QuoteStatus.PENDING.value,
            "revision_message": None,
            "created_at": now,
            "updated_at": now,
        }
    )
    try:
        created = await quote_repo.create(payload)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vendor has already submitted a quotation for this batch",
        ) from None

    await batch_repo.increment_vendors_interested(quote_in.batch_id)
    await audit_repo.record(
        actor_id=vendor_id,
        action="quote.submitted",
        entity_type="quote",
        entity_id=str(created["_id"]),
        society_id=batch.get("society_id"),
        details={"batch_id": quote_in.batch_id, "price_per_unit": quote_in.price_per_unit},
    )
    return QuoteDB(**created)


@router.get(
    "/me",
    response_model=VendorQuotePage,
    summary="List paginated quotations belonging to the authenticated verified vendor",
)
async def get_my_quotes(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    status_filter: Optional[QuoteStatus] = Query(default=None, alias="status"),
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    current_user: UserDB = Depends(require_verified_vendor),
):
    vendor_id = str(current_user.id)
    status_value = status_filter.value if status_filter else None
    quotes, total = await asyncio.gather(
        quote_repo.get_by_vendor(
            vendor_id,
            skip=skip,
            limit=limit,
            status=status_value,
        ),
        quote_repo.count_by_vendor(vendor_id, status=status_value),
    )

    batch_ids = list({str(q["batch_id"]) for q in quotes if q.get("batch_id")})
    batches_by_id = await batch_repo.get_by_ids(batch_ids) if batch_ids else {}

    items = [
        VendorQuoteWithBatch(
            quote=QuoteDB(**q),
            batch=(
                BatchDB(**batches_by_id[str(q["batch_id"])])
                if str(q.get("batch_id")) in batches_by_id
                else None
            ),
        )
        for q in quotes
    ]
    return VendorQuotePage(
        items=items,
        total=total,
        skip=skip,
        limit=limit,
        has_more=(skip + len(items)) < total,
    )


@router.get(
    "/batch/{batch_id}",
    response_model=List[QuoteDB],
    summary="List quotations for a batch (coordinators see all; vendors see own; residents see selected quote post-selection)",
)
async def get_quotes_for_batch(
    batch_id: str,
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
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
        own = await quote_repo.get_by_batch_and_vendor(batch_id, str(current_user.id))
        return [QuoteDB(**own)] if own else []

    membership = await require_society_member(
        current_user, batch.get("society_id", ""), member_repo
    )

    if membership.get("is_coordinator") is True:
        quotes = await quote_repo.get_by_batch(batch_id)
        return [QuoteDB(**q) for q in quotes]

    if (
        batch.get("status")
        in (
            BatchStatus.VENDOR_SELECTED.value,
            BatchStatus.SCHEDULING.value,
            BatchStatus.IN_PROGRESS.value,
            BatchStatus.COMPLETED.value,
        )
        and batch.get("selected_quote_id")
    ):
        selected_quote = await quote_repo.get_by_id(str(batch["selected_quote_id"]))
        return [QuoteDB(**selected_quote)] if selected_quote else []

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Coordinator privileges required to view vendor quotations before selection",
    )


@router.patch(
    "/{quote_id}",
    response_model=QuoteDB,
    summary="Update a pending or revision-requested quotation (owning verified vendor only)",
)
async def update_quote(
    quote_id: str,
    quote_in: QuoteUpdate,
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
    current_user: UserDB = Depends(require_verified_vendor),
):
    if not ObjectId.is_valid(quote_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid quote ID",
        )

    quote = await quote_repo.get_by_id(quote_id)
    if not quote:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quote not found",
        )

    if quote.get("vendor_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vendors can only update their own quotations",
        )

    batch = await batch_repo.get_by_id(quote["batch_id"])
    if not batch or batch.get("status") not in (
        BatchStatus.COLLECTING.value,
        BatchStatus.BIDDING.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Batch is no longer accepting quotation updates",
        )

    if quote.get("status") not in (
        QuoteStatus.PENDING.value,
        QuoteStatus.REVISION_REQUESTED.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only pending or revision-requested quotes can be updated",
        )

    updates = quote_in.model_dump(exclude_unset=True)
    if not updates:
        return QuoteDB(**quote)

    updates["status"] = QuoteStatus.PENDING.value
    updates["updated_at"] = datetime.now(timezone.utc)
    updated = await quote_repo.update(quote_id, updates)
    await audit_repo.record(
        actor_id=str(current_user.id),
        action="quote.updated",
        entity_type="quote",
        entity_id=quote_id,
        society_id=batch.get("society_id"),
    )
    return QuoteDB(**updated)


@router.post(
    "/{quote_id}/revise",
    response_model=QuoteDB,
    summary="Request a quote revision (batch coordinator only)",
)
async def request_quote_revision(
    quote_id: str,
    revise_in: QuoteReviseRequest,
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
    current_user: UserDB = Depends(require_coordinator),
):
    if not ObjectId.is_valid(quote_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid quote ID",
        )

    quote = await quote_repo.get_by_id(quote_id)
    if not quote:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quote not found",
        )

    batch = await batch_repo.get_by_id(quote["batch_id"])
    if not batch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Batch not found",
        )
    await require_society_coordinator(
        current_user, batch.get("society_id", ""), member_repo
    )

    if batch.get("status") not in (
        BatchStatus.COLLECTING.value,
        BatchStatus.BIDDING.value,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot request revision after vendor selection or closure",
        )

    if quote.get("status") in (QuoteStatus.ACCEPTED.value, QuoteStatus.REJECTED.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot request revision for finalized quote",
        )

    updated = await quote_repo.update(
        quote_id,
        {
            "status": QuoteStatus.REVISION_REQUESTED.value,
            "revision_message": revise_in.message.strip(),
            "updated_at": datetime.now(timezone.utc),
        },
    )
    await audit_repo.record(
        actor_id=str(current_user.id),
        action="quote.revision_requested",
        entity_type="quote",
        entity_id=quote_id,
        society_id=batch.get("society_id"),
    )
    return QuoteDB(**updated)


@router.post(
    "/{quote_id}/accept",
    response_model=QuoteDB,
    summary="Atomically accept one vendor quotation for a batch (batch coordinator only)",
)
async def accept_quote(
    quote_id: str,
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
    audit_repo: AuditLogRepository = Depends(get_audit_log_repo),
    current_user: UserDB = Depends(require_coordinator),
):
    if not ObjectId.is_valid(quote_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid quote ID",
        )

    quote = await quote_repo.get_by_id(quote_id)
    if not quote:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Quote not found",
        )

    batch = await batch_repo.get_by_id(quote["batch_id"])
    if not batch:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Batch not found",
        )
    await require_society_coordinator(
        current_user, batch.get("society_id", ""), member_repo
    )

    if quote.get("status") in (QuoteStatus.ACCEPTED.value, QuoteStatus.REJECTED.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quotation has already been finalized",
        )

    # Atomically claim the batch first so concurrent quote acceptances cannot double-award
    claimed_batch = await batch_repo.transition_status(
        quote["batch_id"],
        allowed_statuses=[BatchStatus.COLLECTING.value, BatchStatus.BIDDING.value],
        new_status=BatchStatus.VENDOR_SELECTED.value,
        extra_set={
            "selected_vendor_id": quote["vendor_id"],
            "selected_quote_id": quote_id,
        },
    )
    if not claimed_batch:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A quotation has already been finalized for this batch",
        )

    now = datetime.now(timezone.utc)
    sibling_quotes = await quote_repo.get_by_batch(quote["batch_id"])
    for other in sibling_quotes:
        other_id = str(other["_id"])
        if other_id != quote_id and other.get("status") != QuoteStatus.REJECTED.value:
            await quote_repo.update(
                other_id,
                {"status": QuoteStatus.REJECTED.value, "updated_at": now},
            )

    accepted = await quote_repo.update(
        quote_id,
        {"status": QuoteStatus.ACCEPTED.value, "updated_at": now},
    )
    await audit_repo.record(
        actor_id=str(current_user.id),
        action="quote.accepted",
        entity_type="quote",
        entity_id=quote_id,
        society_id=batch.get("society_id"),
        details={"batch_id": quote["batch_id"], "vendor_id": quote["vendor_id"]},
    )
    return QuoteDB(**accepted)
