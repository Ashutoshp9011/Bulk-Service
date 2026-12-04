import asyncio
import os
import sys
import argparse
from bson import ObjectId

# Add backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.config import settings
from pymongo import AsyncMongoClient

async def verify_vendor(vendor_id: str):
    if not ObjectId.is_valid(vendor_id):
        print(f"Error: {vendor_id} is not a valid ObjectId")
        return

    client = AsyncMongoClient(settings.MONGODB_URI)
    db = client[settings.MONGODB_DATABASE]
    
    result = await db.vendors.update_one(
        {"_id": ObjectId(vendor_id)},
        {"$set": {"is_verified": True}}
    )
    
    if result.modified_count > 0:
        print(f"Successfully verified vendor {vendor_id}")
    else:
        print(f"Could not verify vendor {vendor_id}. Either it doesn't exist or it's already verified.")
        
    client.close()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Verify a vendor in the database")
    parser.add_argument("vendor_id", help="The ObjectId of the vendor to verify")
    args = parser.parse_args()
    
    asyncio.run(verify_vendor(args.vendor_id))
