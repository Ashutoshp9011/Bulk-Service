from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import re
from typing import Any, Dict, List, Optional, Tuple

from app.schemas.savings import BookingSavingsResponse, SavingsSummaryResponse

_RELIABLE_PRICE_PATTERN = re.compile(
    r"^\s*(?:₹|rs\.?|inr)?\s*([0-9]+(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)\s*$",
    re.IGNORECASE,
)


def parse_reliable_price_to_paise(raw_price: Optional[str]) -> Optional[int]:
    """Parse an unambiguous single monetary INR string into positive paise.

    Returns None when the string is missing, non-numeric, a range (e.g. '400-500'),
    or non-positive so callers never guess a reference price.
    """
    if not raw_price or not isinstance(raw_price, str):
        return None
    match = _RELIABLE_PRICE_PATTERN.match(raw_price)
    if not match:
        return None
    numeric_str = match.group(1).replace(",", "")
    try:
        amount = Decimal(numeric_str)
    except InvalidOperation:
        return None
    if amount <= 0:
        return None
    return int((amount * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def compute_booking_savings(booking: Dict[str, Any]) -> Tuple[bool, Optional[int], Optional[str]]:
    """Compute (savings_available, savings_paise, reason) for a single booking."""
    if booking.get("status") != "COMPLETED":
        return False, None, "Savings apply only to completed bookings"

    ref_paise = booking.get("reference_unit_price_paise")
    if not isinstance(ref_paise, int) or isinstance(ref_paise, bool) or ref_paise <= 0:
        return False, None, "Reliable reference price unavailable"

    unit_price = int(booking.get("unit_price_paise", 0))
    unit_count = max(0, int(booking.get("unit_count", 0)))
    raw_savings = (ref_paise - unit_price) * unit_count
    return True, max(0, raw_savings), None


def build_booking_savings_response(booking: Dict[str, Any]) -> BookingSavingsResponse:
    available, savings_paise, reason = compute_booking_savings(booking)
    return BookingSavingsResponse(
        booking_id=str(booking["_id"]),
        status=str(booking.get("status", "")),
        unit_count=int(booking.get("unit_count", 0)),
        unit_price_paise=int(booking.get("unit_price_paise", 0)),
        reference_unit_price_paise=booking.get("reference_unit_price_paise"),
        savings_available=available,
        savings_paise=savings_paise,
        reason=reason,
    )


def summarize_savings(
    scope: str,
    completed_bookings: List[Dict[str, Any]],
    society_id: Optional[str] = None,
) -> SavingsSummaryResponse:
    items = [build_booking_savings_response(b) for b in completed_bookings if b.get("status") == "COMPLETED"]
    completed_count = len(items)
    counted = [item for item in items if item.savings_available and item.savings_paise is not None]
    unavailable_count = completed_count - len(counted)

    if completed_count == 0:
        savings_available = True
        total_savings_paise: Optional[int] = 0
    elif len(counted) == 0:
        # Completed bookings exist, but none had a reliable frozen reference price
        savings_available = False
        total_savings_paise = None
    else:
        savings_available = True
        total_savings_paise = sum(item.savings_paise or 0 for item in counted)

    return SavingsSummaryResponse(
        scope=scope,
        society_id=society_id,
        completed_bookings_count=completed_count,
        counted_bookings_count=len(counted),
        unavailable_bookings_count=unavailable_count,
        savings_available=savings_available,
        total_savings_paise=total_savings_paise,
        bookings=items,
    )
