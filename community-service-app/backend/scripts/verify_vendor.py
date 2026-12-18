import argparse
import asyncio
import os
import sys

from bson import ObjectId

# Add backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database.connection import close_mongo_connection, get_db


async def verify_vendor(vendor_id: str):
    if not ObjectId.is_valid(vendor_id):
        print(f"Error: {vendor_id} is not a valid ObjectId")
        return

    db = get_db()
    try:
        user_result = await db.users.update_one(
            {"_id": ObjectId(vendor_id), "role": "vendor"},
            {"$set": {"is_verified": True}},
        )
        vendor_result = await db.vendors.update_one(
            {"_id": ObjectId(vendor_id)},
            {"$set": {"is_verified": True}},
        )
        if user_result.modified_count > 0 or vendor_result.modified_count > 0:
            print(f"Successfully verified vendor {vendor_id}")
        else:
            print(
                f"Could not verify vendor {vendor_id}. Either it doesn't exist or is already verified."
            )
    finally:
        await close_mongo_connection()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify a vendor in the database")
    parser.add_argument("vendor_id", help="The ObjectId of the vendor to verify")
    args = parser.parse_args()

    asyncio.run(verify_vendor(args.vendor_id))
