from datetime import datetime, timezone
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator

from .base import DBModelMixin


class ReviewCreateRequest(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    tags: List[str] = Field(default_factory=list, max_length=10)
    comment: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, tags: List[str]) -> List[str]:
        cleaned: List[str] = []
        for tag in tags:
            trimmed = tag.strip()
            if len(trimmed) > 50:
                raise ValueError("Each review tag must be 50 characters or less")
            if trimmed and trimmed not in cleaned:
                cleaned.append(trimmed)
        return cleaned

    @field_validator("comment")
    @classmethod
    def clean_comment(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        trimmed = value.strip()
        return trimmed or None


class ReviewDB(DBModelMixin):
    booking_id: str
    batch_id: str
    society_id: str
    vendor_id: str
    resident_user_id: str
    rating: int
    tags: List[str] = Field(default_factory=list)
    comment: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class VendorReviewListResponse(BaseModel):
    vendor_id: str
    average_rating: float
    review_count: int
    reviews: List[ReviewDB]
