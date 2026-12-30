from typing import List, Optional

from pydantic import BaseModel


class BookingSavingsResponse(BaseModel):
    booking_id: str
    status: str
    unit_count: int
    unit_price_paise: int
    reference_unit_price_paise: Optional[int] = None
    savings_available: bool
    savings_paise: Optional[int] = None
    reason: Optional[str] = None


class SavingsSummaryResponse(BaseModel):
    scope: str
    society_id: Optional[str] = None
    completed_bookings_count: int
    counted_bookings_count: int
    unavailable_bookings_count: int
    savings_available: bool
    total_savings_paise: Optional[int] = None
    bookings: List[BookingSavingsResponse]
