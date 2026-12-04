import asyncio
import os
import sys

# Add backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database.client import db_instance
from app.config import settings
from pymongo import AsyncMongoClient, ASCENDING, DESCENDING

async def setup_indexes(db):
    print("Setting up indexes...")
    # Users
    await db.users.create_index("google_sub", unique=True)
    await db.users.create_index("email")
    
    # Society Members
    await db.society_members.create_index([("society_id", ASCENDING), ("user_id", ASCENDING)], unique=True)
    
    # Vendors
    await db.vendors.create_index("user_id", unique=True)
    await db.vendors.create_index("service_pincodes")
    
    # Batches
    await db.batches.create_index([("society_id", ASCENDING), ("status", ASCENDING)])
    await db.batches.create_index([("service_template_id", ASCENDING), ("status", ASCENDING)])
    await db.batches.create_index("created_at")
    
    # Batch Participants
    await db.batch_participants.create_index([("batch_id", ASCENDING), ("user_id", ASCENDING)], unique=True)
    await db.batch_participants.create_index("batch_id")
    
    # Vendor Quotes
    await db.vendor_quotes.create_index([("batch_id", ASCENDING), ("vendor_id", ASCENDING)], unique=True)
    await db.vendor_quotes.create_index("batch_id")
    
    # Service Slots
    await db.service_slots.create_index("batch_id")
    
    # Bookings
    await db.bookings.create_index([("batch_id", ASCENDING), ("resident_user_id", ASCENDING)], unique=True)
    await db.bookings.create_index([("vendor_id", ASCENDING), ("status", ASCENDING)])
    await db.bookings.create_index([("resident_user_id", ASCENDING), ("created_at", DESCENDING)])
    
    # Reviews
    await db.reviews.create_index("booking_id", unique=True)
    
    # Notifications
    await db.notifications.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    
    print("Indexes setup complete.")

async def seed_data(db):
    print("Seeding initial data...")
    
    # Seed Society
    society = await db.societies.find_one({"name": "Green Valley Residency"})
    if not society:
        result = await db.societies.insert_one({
            "name": "Green Valley Residency",
            "short_name": "Green Valley",
            "city": "Pune",
            "area": "Baner",
            "pincode": "411045",
            "active": True
        })
        print(f"Created society with ID {result.inserted_id}")
    
    # Seed Service Templates
    ac_service = await db.service_templates.find_one({"name": "AC Service"})
    if not ac_service:
        result = await db.service_templates.insert_one({
            "name": "AC Service",
            "icon": "Snowflake", # Using lucide-react-native icon equivalent
            "unit_label": "AC",
            "variants": [
                {"name": "Standard Service"},
                {"name": "Deep Cleaning"}
            ],
            "resident_fields": [
                {"name": "split_ac", "type": "counter", "label": "Split AC"},
                {"name": "window_ac", "type": "counter", "label": "Window AC"},
                {"name": "preferred_day", "type": "optional select", "label": "Preferred Service Day"}
            ],
            "reference_market_price_paise": 71000, # 710 INR
            "active": True
        })
        print(f"Created AC Service template with ID {result.inserted_id}")

    print("Seeding complete.")

async def main():
    client = AsyncMongoClient(settings.MONGODB_URI)
    db = client[settings.MONGODB_DATABASE]
    
    await setup_indexes(db)
    await seed_data(db)
    
    client.close()

if __name__ == "__main__":
    asyncio.run(main())
