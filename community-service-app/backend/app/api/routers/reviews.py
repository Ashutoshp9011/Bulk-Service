from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import get_current_active_user
from app.repositories import (
    ReviewRepository,
    UserRepository,
    get_review_repo,
    get_user_repo,
)
from app.schemas.review import ReviewDB, VendorReviewListResponse
from app.schemas.user import UserDB, UserRole

router = APIRouter(prefix="/reviews")


@router.get(
    "/vendor/{vendor_id}",
    response_model=VendorReviewListResponse,
    summary="List public ratings and reviews for a vendor",
)
async def list_vendor_reviews(
    vendor_id: str,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    review_repo: ReviewRepository = Depends(get_review_repo),
    user_repo: UserRepository = Depends(get_user_repo),
    current_user: UserDB = Depends(get_current_active_user),
):
    vendor = await user_repo.get_by_id(vendor_id)
    if not vendor or vendor.get("role") != UserRole.vendor.value:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vendor not found",
        )

    avg_rating, review_count = await review_repo.get_vendor_rating_stats(vendor_id)
    reviews = await review_repo.get_by_vendor(vendor_id, skip=skip, limit=limit)
    return VendorReviewListResponse(
        vendor_id=vendor_id,
        average_rating=avg_rating,
        review_count=review_count,
        reviews=[ReviewDB(**r) for r in reviews],
    )
