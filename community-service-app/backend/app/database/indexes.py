from dataclasses import dataclass
import logging
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

from pymongo import ASCENDING, DESCENDING
from pymongo.errors import PyMongoError

logger = logging.getLogger(__name__)

IndexKeySpec = Tuple[Tuple[str, Any], ...]


@dataclass(frozen=True)
class IndexSpec:
    """Declarative MongoDB index definition with purpose documentation."""

    collection: str
    keys: Tuple[Tuple[str, Any], ...]
    unique: bool = False
    sparse: bool = False
    expire_after_seconds: Optional[int] = None
    purpose: str = ""


INDEX_SPECS: Tuple[IndexSpec, ...] = (
    # Users: authentication lookups and account uniqueness
    IndexSpec(
        collection="users",
        keys=(("google_id", ASCENDING),),
        unique=True,
        sparse=True,
        purpose="Unique Google OAuth subject lookup during sign-in",
    ),
    IndexSpec(
        collection="users",
        keys=(("google_sub", ASCENDING),),
        unique=True,
        sparse=True,
        purpose="Legacy/alternate Google subject lookup during sign-in",
    ),
    IndexSpec(
        collection="users",
        keys=(("email", ASCENDING),),
        unique=True,
        purpose="Unique user email constraint and fallback account resolution",
    ),
    # Sessions: refresh token verification, bulk revocation, and TTL expiry
    IndexSpec(
        collection="sessions",
        keys=(("token_hash", ASCENDING),),
        unique=True,
        purpose="Fast lookup and rotation of active hashed refresh tokens",
    ),
    IndexSpec(
        collection="sessions",
        keys=(("user_id", ASCENDING),),
        purpose="Fast bulk revocation of all active sessions on logout-all",
    ),
    IndexSpec(
        collection="sessions",
        keys=(("expires_at", ASCENDING),),
        expire_after_seconds=0,
        purpose="Automatic TTL eviction of expired refresh sessions",
    ),
    # Societies & Memberships: directory filtering and one-society-per-resident invariant
    IndexSpec(
        collection="societies",
        keys=(("active", ASCENDING),),
        purpose="Filter active residential societies in directory listings",
    ),
    IndexSpec(
        collection="society_members",
        keys=(("society_id", ASCENDING), ("user_id", ASCENDING)),
        unique=True,
        purpose="Unique membership per resident within a society",
    ),
    IndexSpec(
        collection="society_members",
        keys=(("user_id", ASCENDING),),
        unique=True,
        purpose="Enforce one active society per resident and fast coordinator lookup",
    ),
    # Service Templates
    IndexSpec(
        collection="service_templates",
        keys=(("active", ASCENDING),),
        purpose="List active catalog service templates",
    ),
    # Audit Logs
    IndexSpec(
        collection="audit_logs",
        keys=(("entity_type", ASCENDING), ("entity_id", ASCENDING), ("created_at", DESCENDING)),
        purpose="Chronological audit trail per entity",
    ),
    IndexSpec(
        collection="audit_logs",
        keys=(("society_id", ASCENDING), ("created_at", DESCENDING)),
        purpose="Chronological audit trail per society",
    ),
    # Vendors (supplementary profiles)
    IndexSpec(
        collection="vendors",
        keys=(("user_id", ASCENDING),),
        unique=True,
        purpose="Unique supplementary vendor profile per user",
    ),
    IndexSpec(
        collection="vendors",
        keys=(("service_pincodes", ASCENDING),),
        purpose="Filter vendors by serviceable pincodes",
    ),
    # Batches: society views, vendor discovery, selected-vendor jobs, and creation sorting
    IndexSpec(
        collection="batches",
        keys=(("society_id", ASCENDING), ("status", ASCENDING)),
        purpose="List active/status-filtered batches within a society",
    ),
    IndexSpec(
        collection="batches",
        keys=(("status", ASCENDING),),
        purpose="Vendor opportunity discovery across COLLECTING/BIDDING batches",
    ),
    IndexSpec(
        collection="batches",
        keys=(("selected_vendor_id", ASCENDING),),
        sparse=True,
        purpose="Fast lookup of batches awarded to a vendor",
    ),
    IndexSpec(
        collection="batches",
        keys=(("created_at", DESCENDING),),
        purpose="Chronological sorting of batches",
    ),
    # Batch Participants
    IndexSpec(
        collection="batch_participants",
        keys=(("batch_id", ASCENDING), ("user_id", ASCENDING)),
        unique=True,
        purpose="Prevent duplicate joins and speed up batch membership checks",
    ),
    IndexSpec(
        collection="batch_participants",
        keys=(("batch_id", ASCENDING),),
        purpose="List all participants in a batch",
    ),
    # Vendor Quotes
    IndexSpec(
        collection="vendor_quotes",
        keys=(("batch_id", ASCENDING), ("vendor_id", ASCENDING)),
        unique=True,
        purpose="Prevent duplicate quotations per vendor per batch",
    ),
    IndexSpec(
        collection="vendor_quotes",
        keys=(("batch_id", ASCENDING),),
        purpose="Fetch all quotations submitted for a batch",
    ),
    IndexSpec(
        collection="vendor_quotes",
        keys=(("vendor_id", ASCENDING), ("updated_at", DESCENDING)),
        purpose="Paginated sorted lookup for GET /api/v1/quotes/me by vendor",
    ),
    # Service Slots, Bookings, Reviews & Notifications
    IndexSpec(
        collection="service_slots",
        keys=(("batch_id", ASCENDING),),
        purpose="Query time slots allocated to a batch",
    ),
    IndexSpec(
        collection="bookings",
        keys=(("batch_id", ASCENDING), ("resident_user_id", ASCENDING)),
        unique=True,
        purpose="Prevent duplicate bookings per resident per batch",
    ),
    IndexSpec(
        collection="bookings",
        keys=(("vendor_id", ASCENDING), ("status", ASCENDING)),
        purpose="Fetch vendor bookings filtered by lifecycle status",
    ),
    IndexSpec(
        collection="bookings",
        keys=(("resident_user_id", ASCENDING), ("created_at", DESCENDING)),
        purpose="Resident booking history sorted chronologically",
    ),
    IndexSpec(
        collection="bookings",
        keys=(("society_id", ASCENDING), ("status", ASCENDING)),
        purpose="Aggregate completed bookings for society savings summaries",
    ),
    IndexSpec(
        collection="reviews",
        keys=(("booking_id", ASCENDING),),
        unique=True,
        purpose="Enforce one review per booking",
    ),
    IndexSpec(
        collection="reviews",
        keys=(("vendor_id", ASCENDING), ("created_at", DESCENDING)),
        purpose="Fetch vendor reviews newest first and compute ratings",
    ),
    IndexSpec(
        collection="notifications",
        keys=(("user_id", ASCENDING), ("created_at", DESCENDING)),
        purpose="User notifications sorted newest first",
    ),
)


def _normalize_keys(raw_keys: Sequence[Tuple[str, Any]]) -> IndexKeySpec:
    normalized: List[Tuple[str, Any]] = []
    for field, direction in raw_keys:
        if isinstance(direction, float):
            direction = int(direction)
        normalized.append((field, direction))
    return tuple(normalized)


def _matches_options(existing_info: Dict[str, Any], spec: IndexSpec) -> bool:
    if bool(existing_info.get("unique", False)) != spec.unique:
        return False
    if bool(existing_info.get("sparse", False)) != spec.sparse:
        return False
    existing_ttl = existing_info.get("expireAfterSeconds")
    if spec.expire_after_seconds is None:
        return existing_ttl is None
    return existing_ttl == spec.expire_after_seconds


async def ensure_indexes(
    db: Any,
    specs: Iterable[IndexSpec] = INDEX_SPECS,
) -> Dict[str, List[str]]:
    """Inspect existing collection indexes and idempotently create missing ones.

    Never drops existing indexes automatically; logs conflicting options without
    crashing startup and returns a summary dictionary with created/existing/conflicts.
    """
    summary: Dict[str, List[str]] = {
        "created": [],
        "existing": [],
        "conflicts": [],
    }
    by_collection: Dict[str, List[IndexSpec]] = {}
    for spec in specs:
        by_collection.setdefault(spec.collection, []).append(spec)

    for collection_name, collection_specs in by_collection.items():
        collection = db[collection_name]
        try:
            existing_indexes = await collection.index_information()
        except PyMongoError as exc:
            logger.warning(
                "Could not inspect indexes for '%s' (%s).",
                collection_name,
                type(exc).__name__,
            )
            existing_indexes = {}

        existing_by_key: Dict[IndexKeySpec, Tuple[str, Dict[str, Any]]] = {}
        for index_name, info in existing_indexes.items():
            key_sig = _normalize_keys(info.get("key", ()))
            existing_by_key[key_sig] = (index_name, info)

        for spec in collection_specs:
            target_key = _normalize_keys(spec.keys)
            label = f"{collection_name}:{list(target_key)}"
            if target_key in existing_by_key:
                existing_name, existing_info = existing_by_key[target_key]
                if _matches_options(existing_info, spec):
                    summary["existing"].append(f"{label} ({existing_name})")
                else:
                    logger.warning(
                        "Index '%s' on '%s' exists with differing options; skipping overwrite.",
                        existing_name,
                        collection_name,
                    )
                    summary["conflicts"].append(f"{label} ({existing_name})")
                continue

            kwargs: Dict[str, Any] = {}
            if spec.unique:
                kwargs["unique"] = True
            if spec.sparse:
                kwargs["sparse"] = True
            if spec.expire_after_seconds is not None:
                kwargs["expireAfterSeconds"] = spec.expire_after_seconds

            try:
                created_name = await collection.create_index(list(spec.keys), **kwargs)
                summary["created"].append(f"{label} ({created_name})")
            except PyMongoError as exc:
                logger.warning(
                    "Index creation skipped/conflicted on '%s' for %s (%s).",
                    collection_name,
                    list(target_key),
                    type(exc).__name__,
                )
                summary["conflicts"].append(label)

    return summary
