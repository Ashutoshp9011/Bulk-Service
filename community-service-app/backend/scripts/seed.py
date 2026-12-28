import asyncio
import os
import sys

# Add backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database.connection import close_mongo_connection, get_db
from app.database.indexes import ensure_indexes


async def setup_indexes(db):
    print("Setting up indexes...")
    summary = await ensure_indexes(db)
    print(
        f"Indexes setup complete (created={len(summary['created'])}, "
        f"existing={len(summary['existing'])}, conflicts={len(summary['conflicts'])})."
    )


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
