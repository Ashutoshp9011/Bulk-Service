from datetime import datetime, timezone
from typing import List

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import (
    get_current_active_user,
    require_coordinator,
    require_verified_vendor,
)
from app.repositories import (
    BatchRepository,
    QuoteRepository,
    get_batch_repo,
    get_quote_repo,
)
from app.schemas.batch import BatchStatus
from app.schemas.quote import (
    QuoteCreate,
    QuoteDB,
    QuoteReviseRequest,
    QuoteStatus,
    QuoteUpdate,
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
    payload = quote_in.model_dump(exclude={"vendor_id"})
    payload.update(
        {
            "vendor_id": vendor_id,
            "status": QuoteStatus.PENDING.value,
            "revision_message": None,
            "created_at": now,
            "updated_at": now,
        }
    )
    created = await quote_repo.create(payload)
    await batch_repo.update(
        quote_in.batch_id,
        {"vendors_interested": int(batch.get("vendors_interested", 0)) + 1},
    )
    return QuoteDB(**created)


@router.get(
    "/batch/{batch_id}",
    response_model=List[QuoteDB],
    summary="List quotations for a batch (residents/coordinators see all; vendors see own)",
)
async def get_quotes_for_batch(
    batch_id: str,
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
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
        own = await quote_repo.get_by_batch_and_vendor(batch_id, str(current_user.id))
        return [QuoteDB(**own)] if own else []

    if current_user.society_id and current_user.society_id != batch.get("society_id"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot view quotations for another society's batch",
        )

    quotes = await quote_repo.get_by_batch(batch_id)
    return [QuoteDB(**q) for q in quotes]


@router.patch(
    "/{quote_id}",
    response_model=QuoteDB,
    summary="Update a pending or revision-requested quotation (owning verified vendor only)",
)
async def update_quote(
    quote_id: str,
    quote_in: QuoteUpdate,
    quote_repo: QuoteRepository = Depends(get_quote_repo),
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
    if not batch or batch.get("coordinator_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the batch coordinator can request a quote revision",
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
    return QuoteDB(**updated)


@router.post(
    "/{quote_id}/accept",
    response_model=QuoteDB,
    summary="Accept a vendor quotation for a batch (batch coordinator only)",
)
async def accept_quote(
    quote_id: str,
    quote_repo: QuoteRepository = Depends(get_quote_repo),
    batch_repo: BatchRepository = Depends(get_batch_repo),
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
    if not batch or batch.get("coordinator_id") != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the batch coordinator can accept a quotation",
        )

    if quote.get("status") in (QuoteStatus.ACCEPTED.value, QuoteStatus.REJECTED.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quotation has already been finalized",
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
    await batch_repo.update(
        quote["batch_id"],
        {
            "status": BatchStatus.VENDOR_SELECTED.value,
            "selected_vendor_id": quote["vendor_id"],
            "selected_quote_id": quote_id,
        },
    )
    return QuoteDB(**accepted)
