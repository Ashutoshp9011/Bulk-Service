from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

from app.api.routers import api_router
from app.config import settings
from app.database.connection import close_mongo_connection, get_db, ping_db
from app.security.rate_limit import (
    classify_rate_limit,
    get_client_ip,
    rate_limit_exceeded_response,
    rate_limiter,
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    rate_limiter.clear()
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
    rate_limiter.clear()
    await close_mongo_connection()


app = FastAPI(
    title=settings.APP_NAME,
    description="Community bulk-service coordination API for residents, coordinators, and verified vendors.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def enforce_rate_limits(request: Request, call_next):
    classification = classify_rate_limit(
        method=request.method,
        path=request.url.path,
        auth_limit=settings.RATE_LIMIT_AUTH_MAX_REQUESTS,
        write_limit=settings.RATE_LIMIT_WRITE_MAX_REQUESTS,
        read_limit=settings.RATE_LIMIT_READ_MAX_REQUESTS,
    )
    if classification is None:
        return await call_next(request)

    tier, limit = classification
    client_ip = get_client_ip(request, trust_proxy_headers=settings.TRUST_PROXY_HEADERS)
    allowed, remaining, retry_after = rate_limiter.check(
        key=(client_ip, tier),
        limit=limit,
        window_seconds=settings.RATE_LIMIT_WINDOW_SECONDS,
    )
    if not allowed:
        return rate_limit_exceeded_response(limit=limit, retry_after=retry_after)

    response = await call_next(request)
    response.headers["X-RateLimit-Limit"] = str(limit)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(PyMongoError)
async def pymongo_exception_handler(request: Request, exc: PyMongoError):
    logger.error(
        "Database error on %s %s (%s).",
        request.method,
        request.url.path,
        type(exc).__name__,
    )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Database service temporarily unavailable"},
    )


@app.exception_handler(RuntimeError)
async def runtime_exception_handler(request: Request, exc: RuntimeError):
    logger.error(
        "Runtime error on %s %s (%s).",
        request.method,
        request.url.path,
        type(exc).__name__,
    )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Service temporarily unavailable"},
    )


app.include_router(api_router, prefix="/api/v1")


@app.get("/health", tags=["health"], summary="Check API and MongoDB Atlas connectivity")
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
