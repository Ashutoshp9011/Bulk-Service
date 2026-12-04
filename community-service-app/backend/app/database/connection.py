from pymongo import AsyncMongoClient
from app.config import settings

client = None
db = None

def get_db():
    global client, db
    if client is None:
        client = AsyncMongoClient(settings.MONGODB_URI)
        db = client[settings.MONGODB_DATABASE]
    return db

async def close_mongo_connection():
    global client
    if client:
        client.close()
