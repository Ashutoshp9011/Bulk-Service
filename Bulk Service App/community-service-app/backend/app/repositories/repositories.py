from typing import Optional, Dict
from app.repositories.base import BaseRepository

class UserRepository(BaseRepository):
    async def get_by_email(self, email: str) -> Optional[Dict]:
        return await self.collection.find_one({"email": email})

    async def get_by_google_id(self, google_id: str) -> Optional[Dict]:
        return await self.collection.find_one({"google_id": google_id})

class SocietyRepository(BaseRepository):
    pass

class BatchRepository(BaseRepository):
    async def get_active_batches(self, society_id: str = None) -> list[Dict]:
        query = {"status": {"$in": ["COLLECTING", "VENDOR_SELECTED"]}}
        if society_id:
            query["society_id"] = society_id
        return await self.get_all(query)

class QuoteRepository(BaseRepository):
    async def get_by_batch(self, batch_id: str) -> list[Dict]:
        return await self.get_all({"batch_id": batch_id})
        
    async def get_by_vendor(self, vendor_id: str) -> list[Dict]:
        return await self.get_all({"vendor_id": vendor_id})
