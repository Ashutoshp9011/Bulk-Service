from typing import Optional, List, Dict, Any
from bson import ObjectId

class BaseRepository:
    def __init__(self, collection: Any):
        self.collection = collection

    async def get_by_id(self, id: str) -> Optional[Dict]:
        if not ObjectId.is_valid(id):
            return None
        return await self.collection.find_one({"_id": ObjectId(id)})

    async def get_all(self, query: Dict = None, limit: int = 100) -> List[Dict]:
        if query is None:
            query = {}
        cursor = self.collection.find(query).limit(limit)
        return await cursor.to_list(length=limit)

    async def create(self, data: Dict) -> Dict:
        result = await self.collection.insert_one(data)
        return await self.get_by_id(str(result.inserted_id))

    async def update(self, id: str, data: Dict) -> Optional[Dict]:
        if not ObjectId.is_valid(id):
            return None
        await self.collection.update_one({"_id": ObjectId(id)}, {"$set": data})
        return await self.get_by_id(id)

    async def delete(self, id: str) -> bool:
        if not ObjectId.is_valid(id):
            return False
        result = await self.collection.delete_one({"_id": ObjectId(id)})
        return result.deleted_count > 0
