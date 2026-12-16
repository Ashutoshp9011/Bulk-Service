import logging
from typing import Any, Optional

import certifi
from pymongo import AsyncMongoClient
from pymongo.errors import PyMongoError
from pymongo.server_api import ServerApi

from app.config import settings

logger = logging.getLogger(__name__)

client: Optional[AsyncMongoClient] = None
db: Optional[Any] = None


def _build_client_options(uri: str) -> dict[str, Any]:
    options: dict[str, Any] = {
        "serverSelectionTimeoutMS": settings.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
        "connectTimeoutMS": settings.MONGODB_CONNECT_TIMEOUT_MS,
        "socketTimeoutMS": settings.MONGODB_SOCKET_TIMEOUT_MS,
        "retryWrites": True,
    }
    uri_lower = uri.strip().lower()
    if uri_lower.startswith("mongodb+srv://") or "tls=true" in uri_lower or "ssl=true" in uri_lower:
        options["tlsCAFile"] = certifi.where()
        options["server_api"] = ServerApi("1")
    return options


def get_db():
    global client, db
    if client is None or db is None:
        try:
            options = _build_client_options(settings.MONGODB_URI)
            client = AsyncMongoClient(settings.MONGODB_URI, **options)
            db = client[settings.MONGODB_DATABASE]
        except Exception as exc:
            client = None
            db = None
            logger.error("Failed to initialize MongoDB client (%s).", type(exc).__name__)
            raise RuntimeError("Database client initialization failed.") from None
    return db


async def ping_db() -> bool:
    try:
        get_db()
        if client is None:
            return False
        await client.admin.command("ping")
        return True
    except PyMongoError as exc:
        logger.error("MongoDB ping failed (%s).", type(exc).__name__)
        return False
    except Exception as exc:
        logger.error("Unexpected MongoDB ping failure (%s).", type(exc).__name__)
        return False


async def close_mongo_connection():
    global client, db
    if client is not None:
        try:
            await client.close()
        except Exception as exc:
            logger.warning("Error while closing MongoDB client (%s).", type(exc).__name__)
        finally:
            client = None
            db = None
