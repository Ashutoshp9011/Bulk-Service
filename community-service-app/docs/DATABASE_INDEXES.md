# MongoDB Indexes Reference

Indexes are managed idempotently at FastAPI startup by `ensure_indexes(db)` in `backend/app/database/indexes.py` and shared with `backend/scripts/seed.py`.

## Startup Safety Guarantees
- Inspects existing indexes via `collection.index_information()` before calling `create_index(...)`.
- Skips indexes whose normalized key specification and options (`unique`, `sparse`, `expireAfterSeconds`) already exist under any name.
- Never drops existing indexes automatically; option mismatches are logged as warnings without blocking startup.
- Wrapped cleanly in `lifespan` startup exception handling so temporary database unavailability surfaces through `/health` (`503`).

## Index Inventory & Purpose

| Collection | Key Pattern | Constraints / Options | Purpose |
| --- | --- | --- | --- |
| `users` | `("google_id", 1)` | `unique=True, sparse=True` | Unique Google subject lookup on login |
| `users` | `("google_sub", 1)` | `unique=True, sparse=True` | Fallback Google subject lookup |
| `users` | `("email", 1)` | `unique=True` | Prevent duplicate accounts by email |
| `sessions` | `("token_hash", 1)` | `unique=True` | Refresh session token validation and rotation |
| `sessions` | `("user_id", 1)` | — | Bulk session revocation (`POST /api/v1/auth/logout-all`) |
| `sessions` | `("expires_at", 1)` | `expireAfterSeconds=0` | TTL cleanup of expired refresh sessions |
| `societies` | `("active", 1)` | — | Filter active societies in directory listings |
| `society_members` | `[("society_id", 1), ("user_id", 1)]` | `unique=True` | Unique resident membership per society |
| `society_members` | `("user_id", 1)` | `unique=True` | One active society per resident invariant & coordinator lookup |
| `service_templates` | `("active", 1)` | — | Active service catalog listing |
| `audit_logs` | `[("entity_type", 1), ("entity_id", 1), ("created_at", -1)]` | — | Entity audit history |
| `audit_logs` | `[("society_id", 1), ("created_at", -1)]` | — | Society-scoped audit history |
| `vendors` | `("user_id", 1)` | `unique=True` | Supplementary vendor profile uniqueness |
| `vendors` | `("service_pincodes", 1)` | — | Lookup vendors serving target pincodes |
| `batches` | `[("society_id", 1), ("status", 1)]` | — | Society batch list filtered by active lifecycle states |
| `batches` | `("status", 1)` | — | Vendor opportunity discovery across open batches |
| `batches` | `("selected_vendor_id", 1)` | `sparse=True` | Assigned job/batch lookup for a selected vendor |
| `batches` | `("created_at", -1)` | — | Chronological batch listing |
| `batch_participants` | `[("batch_id", 1), ("user_id", 1)]` | `unique=True` | Prevent duplicate joins and speed membership checks |
| `batch_participants` | `("batch_id", 1)` | — | Fetch batch participants list |
| `vendor_quotes` | `[("batch_id", 1), ("vendor_id", 1)]` | `unique=True` | Prevent duplicate vendor quotes on a batch |
| `vendor_quotes` | `("batch_id", 1)` | — | Fetch quotations submitted for a batch |
| `vendor_quotes` | `[("vendor_id", 1), ("updated_at", -1)]` | — | Paginated sorted lookup for `GET /api/v1/quotes/me` |
| `service_slots` | `("batch_id", 1)` | — | Service slot lookup per batch |
| `bookings` | `[("batch_id", 1), ("resident_user_id", 1)]` | `unique=True` | Prevent duplicate resident bookings per batch |
| `bookings` | `[("vendor_id", 1), ("status", 1)]` | — | Vendor bookings by status |
| `bookings` | `[("resident_user_id", 1), ("created_at", -1)]` | — | Resident bookings chronological view |
| `reviews` | `("booking_id", 1)` | `unique=True` | Enforce one review per booking |
| `notifications` | `[("user_id", 1), ("created_at", -1)]` | — | Notification feed per user |
