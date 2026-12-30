from datetime import datetime, timezone
import re
from typing import Any, Dict, List, Optional

from bson import ObjectId
from pymongo import ReturnDocument

from app.repositories.base import BaseRepository


class UserRepository(BaseRepository):
    async def get_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one({"email": email})

    async def get_by_google_id(self, google_id: str) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"$or": [{"google_id": google_id}, {"google_sub": google_id}]}
        )

    async def set_role_atomic(
        self, user_id: str, role: str, now: datetime
    ) -> Optional[Dict[str, Any]]:
        """Update role only while user has no finalized vendor or society state."""
        if not ObjectId.is_valid(user_id):
            return None
        result = await self.collection.update_one(
            {
                "_id": ObjectId(user_id),
                "is_verified": {"$ne": True},
                "$or": [{"society_id": None}, {"society_id": {"$exists": False}}],
            },
            {"$set": {"role": role, "role_selected": True, "updated_at": now}},
        )
        if result.matched_count == 0:
            return None
        return await self.get_by_id(user_id)

    async def increment_jobs_completed(self, user_id: str) -> None:
        if not ObjectId.is_valid(user_id):
            return
        await self.collection.update_one(
            {"_id": ObjectId(user_id)},
            {"$inc": {"jobs_completed": 1}, "$set": {"updated_at": datetime.now(timezone.utc)}},
        )

    async def update_vendor_rating(self, user_id: str, rating: float) -> None:
        if not ObjectId.is_valid(user_id):
            return
        await self.collection.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"rating": rating, "updated_at": datetime.now(timezone.utc)}},
        )


class SocietyRepository(BaseRepository):
    async def list_active(self, limit: int = 50) -> List[Dict[str, Any]]:
        return await self.get_all({"active": {"$ne": False}}, limit=limit)

    async def search(self, query_text: str, limit: int = 20) -> List[Dict[str, Any]]:
        escaped = re.escape(query_text.strip())
        regex = {"$regex": escaped, "$options": "i"}
        query = {
            "$and": [
                {"active": {"$ne": False}},
                {
                    "$or": [
                        {"name": regex},
                        {"short_name": regex},
                        {"area": regex},
                        {"city": regex},
                        {"pincode": regex},
                        {"pin_code": regex},
                    ]
                },
            ]
        }
        return await self.get_all(query, limit=limit)


class SocietyMemberRepository(BaseRepository):
    async def get_by_user(self, user_id: str) -> List[Dict[str, Any]]:
        return await self.get_all({"user_id": user_id}, limit=100)

    async def get_by_society(self, society_id: str) -> List[Dict[str, Any]]:
        return await self.get_all({"society_id": society_id}, limit=500)

    async def get_membership(
        self, society_id: str, user_id: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"society_id": society_id, "user_id": user_id}
        )

    async def update_unit_for_user(
        self, society_id: str, user_id: str, block: str, flat_number: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one_and_update(
            {"society_id": society_id, "user_id": user_id},
            {"$set": {"block": block, "flat_number": flat_number}},
            return_document=ReturnDocument.AFTER,
        )


class ServiceTemplateRepository(BaseRepository):
    async def list_active(self, limit: int = 100) -> List[Dict[str, Any]]:
        return await self.get_all({"active": {"$ne": False}}, limit=limit)


class BatchRepository(BaseRepository):
    async def get_active_batches(
        self, society_id: Optional[str] = None, limit: int = 100
    ) -> List[Dict[str, Any]]:
        query: Dict[str, Any] = {
            "status": {
                "$in": [
                    "COLLECTING",
                    "BIDDING",
                    "VENDOR_SELECTED",
                    "SCHEDULING",
                    "IN_PROGRESS",
                ]
            }
        }
        if society_id:
            query["society_id"] = society_id
        return await self.get_all(query, limit=limit)

    async def increment_participation(
        self, batch_id: str, unit_delta: int
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(batch_id):
            return None
        return await self.collection.find_one_and_update(
            {"_id": ObjectId(batch_id), "status": "COLLECTING"},
            {
                "$inc": {"joined_count": 1, "total_units": unit_delta},
                "$set": {"updated_at": datetime.now(timezone.utc)},
            },
            return_document=ReturnDocument.AFTER,
        )

    async def decrement_participation(
        self, batch_id: str, unit_delta: int
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(batch_id):
            return None
        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(batch_id),
                "joined_count": {"$gte": 1},
                "total_units": {"$gte": unit_delta},
            },
            {
                "$inc": {"joined_count": -1, "total_units": -unit_delta},
                "$set": {"updated_at": datetime.now(timezone.utc)},
            },
            return_document=ReturnDocument.AFTER,
        )

    async def increment_vendors_interested(
        self, batch_id: str
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(batch_id):
            return None
        return await self.collection.find_one_and_update(
            {"_id": ObjectId(batch_id)},
            {
                "$inc": {"vendors_interested": 1},
                "$set": {"updated_at": datetime.now(timezone.utc)},
            },
            return_document=ReturnDocument.AFTER,
        )

    async def transition_status(
        self,
        batch_id: str,
        allowed_statuses: List[str],
        new_status: str,
        extra_set: Optional[Dict[str, Any]] = None,
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(batch_id):
            return None
        updates: Dict[str, Any] = {
            "status": new_status,
            "updated_at": datetime.now(timezone.utc),
        }
        if extra_set:
            updates.update(extra_set)
        return await self.collection.find_one_and_update(
            {"_id": ObjectId(batch_id), "status": {"$in": allowed_statuses}},
            {"$set": updates},
            return_document=ReturnDocument.AFTER,
        )


class BatchParticipantRepository(BaseRepository):
    async def get_by_batch(self, batch_id: str) -> List[Dict[str, Any]]:
        return await self.get_all({"batch_id": batch_id}, limit=500)

    async def get_membership(
        self, batch_id: str, user_id: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"batch_id": batch_id, "user_id": user_id}
        )

    async def get_joined_batch_ids(
        self, batch_ids: List[str], user_id: str
    ) -> set[str]:
        if not batch_ids:
            return set()
        cursor = self.collection.find(
            {"batch_id": {"$in": batch_ids}, "user_id": user_id},
            {"batch_id": 1},
        )
        docs = await cursor.to_list(length=len(batch_ids))
        return {str(d["batch_id"]) for d in docs if d.get("batch_id")}

    async def delete_membership(
        self, batch_id: str, user_id: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one_and_delete(
            {"batch_id": batch_id, "user_id": user_id}
        )


class QuoteRepository(BaseRepository):
    async def get_by_batch(self, batch_id: str) -> List[Dict[str, Any]]:
        return await self.get_all({"batch_id": batch_id})

    async def get_by_vendor(
        self,
        vendor_id: str,
        skip: int = 0,
        limit: int = 50,
        status: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        query: Dict[str, Any] = {"vendor_id": vendor_id}
        if status:
            query["status"] = status
        return await self.get_all(
            query,
            limit=limit,
            skip=skip,
            sort=[("updated_at", -1), ("_id", -1)],
        )

    async def count_by_vendor(
        self, vendor_id: str, status: Optional[str] = None
    ) -> int:
        query: Dict[str, Any] = {"vendor_id": vendor_id}
        if status:
            query["status"] = status
        return await self.count(query)

    async def get_by_batch_and_vendor(
        self, batch_id: str, vendor_id: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"batch_id": batch_id, "vendor_id": vendor_id}
        )


class ServiceSlotRepository(BaseRepository):
    async def get_by_batch(
        self, batch_id: str, active_only: bool = False
    ) -> List[Dict[str, Any]]:
        query: Dict[str, Any] = {"batch_id": batch_id}
        if active_only:
            query["is_active"] = True
        return await self.get_all(query, sort=[("starts_at", 1)])

    async def reserve_capacity(
        self, slot_id: str, batch_id: str, vendor_id: str, now: datetime
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(slot_id):
            return None
        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(slot_id),
                "batch_id": batch_id,
                "vendor_id": vendor_id,
                "is_active": True,
                "starts_at": {"$gt": now},
                "$expr": {"$lt": ["$reserved_count", "$capacity"]},
            },
            {"$inc": {"reserved_count": 1}},
            return_document=ReturnDocument.AFTER,
        )

    async def release_capacity(self, slot_id: str, batch_id: str) -> bool:
        if not ObjectId.is_valid(slot_id):
            return False
        result = await self.collection.update_one(
            {
                "_id": ObjectId(slot_id),
                "batch_id": batch_id,
                "reserved_count": {"$gt": 0},
            },
            {"$inc": {"reserved_count": -1}},
        )
        return result.modified_count == 1


class BookingRepository(BaseRepository):
    async def get_by_batch_and_resident(
        self, batch_id: str, resident_user_id: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"batch_id": batch_id, "resident_user_id": resident_user_id}
        )

    async def get_by_resident(self, resident_user_id: str) -> List[Dict[str, Any]]:
        return await self.get_all(
            {"resident_user_id": resident_user_id},
            sort=[("created_at", -1)],
        )

    async def get_by_vendor(self, vendor_id: str) -> List[Dict[str, Any]]:
        return await self.get_all(
            {"vendor_id": vendor_id},
            sort=[("created_at", -1)],
        )

    async def schedule(
        self,
        booking_id: str,
        resident_user_id: str,
        slot_id: str,
        scheduled_at: datetime,
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(booking_id):
            return None
        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(booking_id),
                "resident_user_id": resident_user_id,
                "status": "CONFIRMED",
            },
            {
                "$set": {
                    "slot_id": slot_id,
                    "status": "SCHEDULED",
                    "scheduled_at": scheduled_at,
                    "updated_at": scheduled_at,
                }
            },
            return_document=ReturnDocument.AFTER,
        )

    async def start_service(
        self, booking_id: str, vendor_id: str, now: datetime
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(booking_id):
            return None
        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(booking_id),
                "vendor_id": vendor_id,
                "status": "SCHEDULED",
            },
            {
                "$set": {
                    "status": "IN_PROGRESS",
                    "started_at": now,
                    "updated_at": now,
                }
            },
            return_document=ReturnDocument.AFTER,
        )

    async def set_completion_otp(
        self,
        booking_id: str,
        resident_user_id: str,
        otp_hash: str,
        otp_salt: str,
        generated_at: datetime,
        expires_at: datetime,
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(booking_id):
            return None
        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(booking_id),
                "resident_user_id": resident_user_id,
                "status": {"$in": ["SCHEDULED", "IN_PROGRESS"]},
            },
            {
                "$set": {
                    "otp_hash": otp_hash,
                    "otp_salt": otp_salt,
                    "otp_generated_at": generated_at,
                    "otp_expires_at": expires_at,
                    "otp_attempts": 0,
                    "otp_used_at": None,
                    "updated_at": generated_at,
                }
            },
            return_document=ReturnDocument.AFTER,
        )

    async def increment_otp_attempts(
        self,
        booking_id: str,
        vendor_id: str,
        now: datetime,
        max_attempts: int = 5,
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(booking_id):
            return None
        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(booking_id),
                "vendor_id": vendor_id,
                "status": {"$in": ["SCHEDULED", "IN_PROGRESS"]},
                "otp_used_at": None,
                "otp_attempts": {"$lt": max_attempts},
            },
            {
                "$inc": {"otp_attempts": 1},
                "$set": {"updated_at": now},
            },
            return_document=ReturnDocument.AFTER,
        )

    async def complete_with_otp(
        self,
        booking_id: str,
        vendor_id: str,
        expected_otp_hash: str,
        now: datetime,
        max_attempts: int = 5,
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(booking_id):
            return None
        return await self.collection.find_one_and_update(
            {
                "_id": ObjectId(booking_id),
                "vendor_id": vendor_id,
                "status": {"$in": ["SCHEDULED", "IN_PROGRESS"]},
                "otp_hash": expected_otp_hash,
                "otp_used_at": None,
                "otp_expires_at": {"$gt": now},
                "otp_attempts": {"$lt": max_attempts},
            },
            {
                "$set": {
                    "status": "COMPLETED",
                    "completed_at": now,
                    "otp_used_at": now,
                    "updated_at": now,
                },
                "$unset": {
                    "otp_hash": "",
                    "otp_salt": "",
                },
            },
            return_document=ReturnDocument.AFTER,
        )

    async def mark_rated(self, booking_id: str) -> None:
        if not ObjectId.is_valid(booking_id):
            return
        await self.collection.update_one(
            {"_id": ObjectId(booking_id)},
            {"$set": {"has_rating": True, "updated_at": datetime.now(timezone.utc)}},
        )

    async def get_completed_by_resident(
        self, resident_user_id: str
    ) -> List[Dict[str, Any]]:
        return await self.get_all(
            {"resident_user_id": resident_user_id, "status": "COMPLETED"},
            sort=[("completed_at", -1), ("updated_at", -1)],
            limit=500,
        )

    async def get_completed_by_society(self, society_id: str) -> List[Dict[str, Any]]:
        return await self.get_all(
            {"society_id": society_id, "status": "COMPLETED"},
            sort=[("completed_at", -1), ("updated_at", -1)],
            limit=500,
        )

    async def count_completed_for_batch(self, batch_id: str) -> int:
        return await self.count({"batch_id": batch_id, "status": "COMPLETED"})


class ReviewRepository(BaseRepository):
    async def get_by_booking(self, booking_id: str) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one({"booking_id": booking_id})

    async def get_by_vendor(
        self, vendor_id: str, skip: int = 0, limit: int = 50
    ) -> List[Dict[str, Any]]:
        return await self.get_all(
            {"vendor_id": vendor_id},
            skip=skip,
            limit=limit,
            sort=[("created_at", -1)],
        )

    async def get_vendor_rating_stats(self, vendor_id: str) -> tuple[float, int]:
        pipeline = [
            {"$match": {"vendor_id": vendor_id}},
            {
                "$group": {
                    "_id": "$vendor_id",
                    "avg_rating": {"$avg": "$rating"},
                    "count": {"$sum": 1},
                }
            },
        ]
        cursor = await self.collection.aggregate(pipeline)
        rows = await cursor.to_list(length=1)
        if not rows:
            return 0.0, 0
        avg_val = round(float(rows[0].get("avg_rating") or 0.0), 2)
        count_val = int(rows[0].get("count") or 0)
        return avg_val, count_val


class RefreshSessionRepository(BaseRepository):
    async def create_session(
        self, user_id: str, token_hash: str, expires_at: datetime
    ) -> Dict[str, Any]:
        return await self.create(
            {
                "user_id": user_id,
                "token_hash": token_hash,
                "revoked": False,
                "created_at": datetime.now(timezone.utc),
                "expires_at": expires_at,
            }
        )

    async def get_active_by_hash(self, token_hash: str) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {
                "token_hash": token_hash,
                "revoked": {"$ne": True},
                "expires_at": {"$gt": datetime.now(timezone.utc)},
            }
        )

    async def revoke_by_hash(self, token_hash: str) -> bool:
        result = await self.collection.update_one(
            {"token_hash": token_hash, "revoked": {"$ne": True}},
            {"$set": {"revoked": True, "revoked_at": datetime.now(timezone.utc)}},
        )
        return result.modified_count > 0

    async def revoke_all_for_user(self, user_id: str) -> int:
        result = await self.collection.update_many(
            {"user_id": user_id, "revoked": {"$ne": True}},
            {"$set": {"revoked": True, "revoked_at": datetime.now(timezone.utc)}},
        )
        return result.modified_count


class AuditLogRepository(BaseRepository):
    async def record(
        self,
        actor_id: str,
        action: str,
        entity_type: str,
        entity_id: str,
        society_id: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        return await self.create(
            {
                "actor_id": actor_id,
                "action": action,
                "entity_type": entity_type,
                "entity_id": entity_id,
                "society_id": society_id,
                "details": details or {},
                "created_at": datetime.now(timezone.utc),
            }
        )
