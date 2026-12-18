import argparse
import asyncio
import os
import sys

from bson import ObjectId

# Add backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database.connection import close_mongo_connection, get_db


async def set_coordinator(society_id: str, user_id: str):
    if not ObjectId.is_valid(society_id) or not ObjectId.is_valid(user_id):
        print("Error: Invalid ObjectId for society_id or user_id")
        return

    db = get_db()
    try:
        user_result = await db.users.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"is_coordinator": True, "society_id": society_id}},
        )
        member_result = await db.society_members.update_one(
            {"society_id": society_id, "user_id": user_id},
            {"$set": {"is_coordinator": True}},
        )
        if user_result.matched_count > 0 or member_result.modified_count > 0:
            print(
                f"Successfully set user {user_id} as coordinator for society {society_id}"
            )
        else:
            print(
                "Could not set coordinator. Check if the user and society membership exist."
            )
    finally:
        await close_mongo_connection()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Set a user as a coordinator for a society"
    )
    parser.add_argument("society_id", help="The ObjectId of the society")
    parser.add_argument("user_id", help="The ObjectId of the user")
    args = parser.parse_args()

    asyncio.run(set_coordinator(args.society_id, args.user_id))
