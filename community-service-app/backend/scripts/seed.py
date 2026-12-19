import asyncio
import os
import sys

from pymongo import ASCENDING, DESCENDING

# Add backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database.connection import close_mongo_connection, get_db


async def setup_indexes(db):
    print("Setting up indexes...")
    # Users
    await db.users.create_index("google_id", unique=True, sparse=True)
    await db.users.create_index("google_sub", unique=True, sparse=True)
    await db.users.create_index("email", unique=True)

    # Sessions
    await db.sessions.create_index("token_hash", unique=True)
    await db.sessions.create_index("expires_at", expireAfterSeconds=0)

    # Society Members (one active society per resident)
    await db.society_members.create_index(
        [("society_id", ASCENDING), ("user_id", ASCENDING)], unique=True
    )
    await db.society_members.create_index("user_id", unique=True)

    # Audit Logs
    await db.audit_logs.create_index([("entity_type", ASCENDING), ("entity_id", ASCENDING), ("created_at", DESCENDING)])
    await db.audit_logs.create_index([("society_id", ASCENDING), ("created_at", DESCENDING)])

    # Vendors (optional supplementary profile collection)
    await db.vendors.create_index("user_id", unique=True)
    await db.vendors.create_index("service_pincodes")

    # Batches
    await db.batches.create_index([("society_id", ASCENDING), ("status", ASCENDING)])
    await db.batches.create_index("created_at")

    # Batch Participants
    await db.batch_participants.create_index(
        [("batch_id", ASCENDING), ("user_id", ASCENDING)], unique=True
    )
    await db.batch_participants.create_index("batch_id")

    # Vendor Quotes
    await db.vendor_quotes.create_index(
        [("batch_id", ASCENDING), ("vendor_id", ASCENDING)], unique=True
    )
    await db.vendor_quotes.create_index("batch_id")

    # Service Slots
    await db.service_slots.create_index("batch_id")

    # Bookings
    await db.bookings.create_index(
        [("batch_id", ASCENDING), ("resident_user_id", ASCENDING)], unique=True
    )
    await db.bookings.create_index([("vendor_id", ASCENDING), ("status", ASCENDING)])
    await db.bookings.create_index(
        [("resident_user_id", ASCENDING), ("created_at", DESCENDING)]
    )

    # Reviews & Notifications
    await db.reviews.create_index("booking_id", unique=True)
    await db.notifications.create_index(
        [("user_id", ASCENDING), ("created_at", DESCENDING)]
    )

    print("Indexes setup complete.")


async def seed_data(db):
    print("Seeding initial data...")

    society = await db.societies.find_one({"name": "Green Valley Residency"})
    if not society:
        result = await db.societies.insert_one(
            {
                "name": "Green Valley Residency",
                "short_name": "Green Valley",
                "city": "Pune",
                "area": "Baner",
                "pincode": "411045",
                "active": True,
            }
        )
        print(f"Created society with ID {result.inserted_id}")

    ac_service = await db.service_templates.find_one({"name": "AC Service"})
    if not ac_service:
        result = await db.service_templates.insert_one(
            {
                "name": "AC Service",
                "icon": "Snowflake",
                "unit_label": "AC",
                "variants": [
                    {"name": "Standard Service"},
                    {"name": "Deep Cleaning"},
                ],
                "resident_fields": [
                    {"name": "split_ac", "type": "counter", "label": "Split AC"},
                    {"name": "window_ac", "type": "counter", "label": "Window AC"},
                    {
                        "name": "preferred_day",
                        "type": "optional select",
                        "label": "Preferred Service Day",
                    },
                ],
                "reference_market_price_paise": 71000,
                "active": True,
            }
        )
        print(f"Created AC Service template with ID {result.inserted_id}")

    print("Seeding complete.")


async def main():
    db = get_db()
    try:
        await setup_indexes(db)
        await seed_data(db)
    finally:
        await close_mongo_connection()


if __name__ == "__main__":
    asyncio.run(main())
