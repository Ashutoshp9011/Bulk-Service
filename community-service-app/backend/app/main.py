import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routers import api_router
from app.config import settings
from app.database.connection import close_mongo_connection, get_db, ping_db

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        get_db()
        if await ping_db():
            logger.info("Connected to MongoDB database '%s'.", settings.MONGODB_DATABASE)
        else:
            logger.error(
                "MongoDB ping failed during startup for database '%s'. "
                "Verify MONGODB_URI, Atlas network access, and credentials.",
                settings.MONGODB_DATABASE,
            )
    except Exception as exc:
        logger.error("MongoDB initialization error during startup (%s).", type(exc).__name__)
    yield
    await close_mongo_connection()


app = FastAPI(
    title=settings.APP_NAME,
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")


@app.get("/health")
async def health_check():
    db_ok = await ping_db()
    if not db_ok:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "unavailable",
                "app": settings.APP_NAME,
                "database": "unavailable",
            },
        )
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "database": "connected",
    }
