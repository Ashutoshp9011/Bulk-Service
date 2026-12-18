from typing import Any, Dict, List, Optional

from bson import ObjectId


class BaseRepository:
    def __init__(self, collection: Any):
        self.collection = collection

    async def get_by_id(self, id: str) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(id):
            return None
        return await self.collection.find_one({"_id": ObjectId(id)})

    async def find_one(self, query: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        return await self.collection.find_one(query)

    async def get_all(
        self,
        query: Optional[Dict[str, Any]] = None,
        limit: int = 100,
        sort: Optional[List[tuple[str, int]]] = None,
    ) -> List[Dict[str, Any]]:
        cursor = self.collection.find(query or {})
        if sort:
            cursor = cursor.sort(sort)
        cursor = cursor.limit(limit)
        return await cursor.to_list(length=limit)

    async def create(self, data: Dict[str, Any]) -> Dict[str, Any]:
        result = await self.collection.insert_one(data)
        created = await self.get_by_id(str(result.inserted_id))
        return created or {**data, "_id": result.inserted_id}

    async def update(
        self, id: str, data: Dict[str, Any]
    ) -> Optional[Dict[str, Any]]:
        if not ObjectId.is_valid(id):
            return None
        await self.collection.update_one({"_id": ObjectId(id)}, {"$set": data})
        return await self.get_by_id(id)

    async def delete(self, id: str) -> bool:
        if not ObjectId.is_valid(id):
            return False
        result = await self.collection.delete_one({"_id": ObjectId(id)})
        return result.deleted_count > 0
