from fastapi import APIRouter
from app.api.routes import auth, societies, service_templates

router = APIRouter()

router.include_router(auth.router, prefix="/auth", tags=["auth"])
router.include_router(societies.router, prefix="/societies", tags=["societies"])
router.include_router(service_templates.router, prefix="/services", tags=["services"])
