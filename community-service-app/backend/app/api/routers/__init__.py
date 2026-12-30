from fastapi import APIRouter

from .auth import router as auth_router
from .batches import router as batches_router
from .bookings import router as bookings_router
from .quotes import router as quotes_router
from .reviews import router as reviews_router
from .savings import router as savings_router
from .services import router as services_router
from .societies import router as societies_router
from .slots import router as slots_router
from .users import router as users_router

api_router = APIRouter()
api_router.include_router(auth_router, prefix="/auth", tags=["auth"])
api_router.include_router(users_router, prefix="/users", tags=["users"])
api_router.include_router(societies_router, prefix="/societies", tags=["societies"])
api_router.include_router(services_router, prefix="/services", tags=["services"])
api_router.include_router(batches_router, prefix="/batches", tags=["batches"])
api_router.include_router(bookings_router, tags=["bookings"])
api_router.include_router(quotes_router, prefix="/quotes", tags=["quotes"])
api_router.include_router(reviews_router, tags=["reviews"])
api_router.include_router(savings_router, tags=["savings"])
api_router.include_router(slots_router, tags=["slots"])
