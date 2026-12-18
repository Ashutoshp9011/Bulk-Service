from typing import List

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.repositories import ServiceTemplateRepository, get_service_template_repo
from app.schemas.service_template import ServiceTemplateDB

router = APIRouter()


@router.get("", response_model=List[ServiceTemplateDB], summary="List active service templates")
async def get_service_templates(
    template_repo: ServiceTemplateRepository = Depends(get_service_template_repo),
):
    templates = await template_repo.list_active()
    return [ServiceTemplateDB(**t) for t in templates]


@router.get("/{template_id}", response_model=ServiceTemplateDB, summary="Get service template by ID")
async def get_service_template(
    template_id: str,
    template_repo: ServiceTemplateRepository = Depends(get_service_template_repo),
):
    if not ObjectId.is_valid(template_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid template ID",
        )
    template = await template_repo.get_by_id(template_id)
    if not template:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Template not found",
        )
    return ServiceTemplateDB(**template)
