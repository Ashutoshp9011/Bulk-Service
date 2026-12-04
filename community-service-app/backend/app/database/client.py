from pymongo import AsyncMongoClient
from app.config import settings

class Database:
    client: AsyncMongoClient = None
    db = None

db_instance = Database()

async def connect_to_mongo():
    db_instance.client = AsyncMongoClient(settings.MONGODB_URI)
    db_instance.db = db_instance.client[settings.MONGODB_DATABASE]
    print("Connected to MongoDB")

async def close_mongo_connection():
    if db_instance.client:
        db_instance.client.close()
        print("Closed MongoDB connection")

def get_db():
    return db_instance.db
