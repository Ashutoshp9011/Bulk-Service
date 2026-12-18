from datetime import datetime, timezone
import re
from typing import Any, Dict, List, Optional

from bson import ObjectId

from app.repositories.base import BaseRepository


class UserRepository(BaseRepository):
    async def get_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one({"email": email})

    async def get_by_google_id(self, google_id: str) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"$or": [{"google_id": google_id}, {"google_sub": google_id}]}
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

    async def get_membership(
        self, society_id: str, user_id: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"society_id": society_id, "user_id": user_id}
        )


class ServiceTemplateRepository(BaseRepository):
    async def list_active(self, limit: int = 100) -> List[Dict[str, Any]]:
        return await self.get_all({"active": {"$ne": False}}, limit=limit)


class BatchRepository(BaseRepository):
    async def get_active_batches(
        self, society_id: Optional[str] = None, limit: int = 100
    ) -> List[Dict[str, Any]]:
        query: Dict[str, Any] = {
            "status": {"$in": ["COLLECTING", "BIDDING", "VENDOR_SELECTED"]}
        }
        if society_id:
            query["society_id"] = society_id
        return await self.get_all(query, limit=limit)

    async def increment_participation(
        self, batch_id: str, unit_delta: int
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(batch_id):
            return None
        await self.collection.update_one(
            {"_id": ObjectId(batch_id)},
            {"$inc": {"joined_count": 1, "total_units": unit_delta}},
        )
        return await self.get_by_id(batch_id)


class BatchParticipantRepository(BaseRepository):
    async def get_by_batch(self, batch_id: str) -> List[Dict[str, Any]]:
        return await self.get_all({"batch_id": batch_id}, limit=500)

    async def get_membership(
        self, batch_id: str, user_id: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"batch_id": batch_id, "user_id": user_id}
        )


class QuoteRepository(BaseRepository):
    async def get_by_batch(self, batch_id: str) -> List[Dict[str, Any]]:
        return await self.get_all({"batch_id": batch_id})

    async def get_by_vendor(self, vendor_id: str) -> List[Dict[str, Any]]:
        return await self.get_all({"vendor_id": vendor_id})

    async def get_by_batch_and_vendor(
        self, batch_id: str, vendor_id: str
    ) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(
            {"batch_id": batch_id, "vendor_id": vendor_id}
        )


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
            {"token_hash": token_hash, "revoked": {"$ne": True}}
        )

    async def revoke_by_hash(self, token_hash: str) -> bool:
        result = await self.collection.update_one(
            {"token_hash": token_hash},
            {"$set": {"revoked": True, "revoked_at": datetime.now(timezone.utc)}},
        )
        return result.modified_count > 0
