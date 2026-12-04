from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from typing import Dict, Any
from app.database.client import get_db
from app.auth.google import verify_google_token
from app.auth.security import create_access_token, create_refresh_token
from app.models.user import UserInDB, UserCreate
from app.api.dependencies import get_current_active_user
import uuid

router = APIRouter()

class GoogleLoginRequest(BaseModel):
    token: str

class RefreshTokenRequest(BaseModel):
    refresh_token: str

@router.post("/google")
async def google_login(request: GoogleLoginRequest, db = Depends(get_db)):
    idinfo = verify_google_token(request.token)
    google_sub = idinfo.get("sub")
    email = idinfo.get("email")
    name = idinfo.get("name")
    picture = idinfo.get("picture")

    if not google_sub or not email:
        raise HTTPException(status_code=400, detail="Invalid Google token payload")

    # Find or create user
    user = await db.users.find_one({"google_sub": google_sub})
    
    if not user:
        new_user = UserCreate(
            google_sub=google_sub,
            email=email,
            name=name,
            avatar_url=picture
        )
        result = await db.users.insert_one(new_user.model_dump())
        user_id = str(result.inserted_id)
        user_role = new_user.role
    else:
        user_id = str(user["_id"])
        user_role = user.get("role", "resident")

    access_token = create_access_token(subject=user_id)
    refresh_token = create_refresh_token(subject=user_id)

    # In production, we should hash the refresh token and store in DB
    # For MVP, we will store the hash or token ID in `sessions` collection
    # Here we are just keeping it simple for the MVP
    await db.sessions.insert_one({
        "user_id": user_id,
        "refresh_token_id": str(uuid.uuid4()), # Placeholder for robust token rotation
        "created_at": idinfo.get("iat")
    })

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": {
            "id": user_id,
            "email": email,
            "name": name,
            "role": user_role
        }
    }

@router.get("/me")
async def get_me(current_user: UserInDB = Depends(get_current_active_user)):
    return current_user
