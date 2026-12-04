from fastapi import APIRouter, Depends, HTTPException, status
from google.oauth2 import id_token
from google.auth.transport import requests
from pydantic import BaseModel
from typing import Optional

from app.config import settings
from app.repositories import UserRepository, get_user_repo
from app.schemas.user import UserDB, UserCreate, UserRole
from app.security.jwt import create_access_token, create_refresh_token

router = APIRouter()

class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserDB

class GoogleLoginRequest(BaseModel):
    id_token: str
    role: UserRole

@router.post("/google", response_model=TokenResponse)
async def google_login(
    request: GoogleLoginRequest, 
    user_repo: UserRepository = Depends(get_user_repo)
):
    try:
        # Verify the Google ID token
        idinfo = id_token.verify_oauth2_token(
            request.id_token, 
            requests.Request(), 
            None # Allow all audiences, filter later if needed
        )
        
        if idinfo['aud'] not in settings.google_allowed_client_ids_list:
            raise ValueError("Invalid audience")
            
        email = idinfo['email']
        name = idinfo.get('name', '')
        google_id = idinfo['sub']
        picture = idinfo.get('picture')

        # Check if user exists
        user_data = await user_repo.get_by_email(email)
        
        if not user_data:
            # Create new user
            new_user = {
                "email": email,
                "name": name,
                "role": request.role,
                "google_id": google_id,
                "picture": picture,
                "is_coordinator": False,
                "rating": 0.0,
                "jobs_completed": 0,
                "service_categories": []
            }
            user_data = await user_repo.create(new_user)
            
        user = UserDB(**user_data)
        
        # Create tokens
        access_token = create_access_token(subject=str(user.id))
        refresh_token = create_refresh_token(subject=str(user.id))
        
        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "user": user
        }
        
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid token: {str(e)}",
        )
