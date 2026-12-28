import asyncio
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from pydantic import BaseModel, Field, field_validator, model_validator

from app.api.deps import get_current_active_user, resolve_membership_identity
from app.config import settings
from app.repositories import (
    RefreshSessionRepository,
    SocietyMemberRepository,
    UserRepository,
    get_refresh_session_repo,
    get_society_member_repo,
    get_user_repo,
)
from app.schemas.user import UserDB, UserRole
from app.security.jwt import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_token,
)

router = APIRouter()


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserDB


class GoogleLoginRequest(BaseModel):
    id_token: Optional[str] = Field(default=None, min_length=1, max_length=8192)
    token: Optional[str] = Field(default=None, min_length=1, max_length=8192)
    role: Optional[UserRole] = None

    @model_validator(mode="after")
    def validate_token_present(self) -> "GoogleLoginRequest":
        raw_token = (self.id_token or self.token or "").strip()
        if not raw_token:
            raise ValueError("id_token is required")
        self.id_token = raw_token
        return self


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=1, max_length=8192)

    @field_validator("refresh_token")
    @classmethod
    def strip_token(cls, value: str) -> str:
        token = value.strip()
        if not token:
            raise ValueError("refresh_token cannot be blank")
        return token


def _verify_google_id_token(raw_token: str) -> dict:
    try:
        idinfo = id_token.verify_oauth2_token(
            raw_token,
            google_requests.Request(),
            None,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid Google token: {str(exc)}",
        ) from None

    allowed_audiences = settings.google_allowed_client_ids_list
    if idinfo.get("aud") not in allowed_audiences:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google token audience",
        )

    if idinfo.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google token issuer",
        )

    if not idinfo.get("email") or not idinfo.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token payload missing required claims",
        )

    if not idinfo.get("email_verified", False):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email is not verified",
        )
    return idinfo


async def _issue_token_pair(
    user: UserDB,
    session_repo: RefreshSessionRepository,
) -> TokenResponse:
    access_token = create_access_token(subject=str(user.id))
    refresh_token = create_refresh_token(subject=str(user.id))
    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_DAYS)
    await session_repo.create_session(
        user_id=str(user.id),
        token_hash=hash_token(refresh_token),
        expires_at=expires_at,
    )
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=user,
    )


@router.post("/google", response_model=TokenResponse, summary="Login or register with Google ID token")
async def google_login(
    request: GoogleLoginRequest,
    user_repo: UserRepository = Depends(get_user_repo),
    session_repo: RefreshSessionRepository = Depends(get_refresh_session_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
):
    idinfo = await asyncio.to_thread(_verify_google_id_token, request.id_token or "")
    email = idinfo["email"]
    name = idinfo.get("name") or email.split("@")[0]
    google_id = idinfo["sub"]
    picture = idinfo.get("picture")

    user_data = await user_repo.get_by_google_id(google_id)
    if not user_data:
        user_data = await user_repo.get_by_email(email)

    now = datetime.now(timezone.utc)
    if not user_data:
        chosen_role = request.role.value if request.role else UserRole.resident.value
        new_user = {
            "email": email,
            "name": name,
            "role": chosen_role,
            "role_selected": request.role is not None,
            "google_id": google_id,
            "google_sub": google_id,
            "picture": picture,
            "is_verified": False,
            "rating": 0.0,
            "jobs_completed": 0,
            "service_categories": [],
            "service_pincodes": [],
            "status": "active",
            "created_at": now,
            "updated_at": now,
        }
        user_data = await user_repo.create(new_user)
    else:
        if user_data.get("status", "active") != "active":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is inactive or suspended",
            )
        if not user_data.get("google_id"):
            user_data = await user_repo.update(
                str(user_data["_id"]),
                {"google_id": google_id, "google_sub": google_id, "updated_at": now},
            )

    user = await resolve_membership_identity(UserDB(**user_data), member_repo)
    return await _issue_token_pair(user, session_repo)


@router.post("/refresh", response_model=TokenResponse, summary="Rotate refresh token and issue new access token")
async def refresh_access_token(
    request: RefreshTokenRequest,
    user_repo: UserRepository = Depends(get_user_repo),
    session_repo: RefreshSessionRepository = Depends(get_refresh_session_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
):
    payload = decode_token(request.refresh_token, expected_type="refresh")
    user_id = str(payload["sub"])
    token_hash = hash_token(request.refresh_token)

    session = await session_repo.get_active_by_hash(token_hash)
    if not session or session.get("user_id") != user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh session is invalid or revoked",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_data = await user_repo.get_by_id(user_id)
    if not user_data:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account no longer exists",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if user_data.get("status", "active") != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive or suspended",
        )

    if not await session_repo.revoke_by_hash(token_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh session is invalid or already rotated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = await resolve_membership_identity(UserDB(**user_data), member_repo)
    return await _issue_token_pair(user, session_repo)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="Revoke a refresh token session")
async def logout(
    request: RefreshTokenRequest,
    session_repo: RefreshSessionRepository = Depends(get_refresh_session_repo),
):
    decode_token(request.refresh_token, expected_type="refresh")
    await session_repo.revoke_by_hash(hash_token(request.refresh_token))
    return None


@router.post(
    "/logout-all",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke all refresh token sessions for the current user",
)
async def logout_all(
    current_user: UserDB = Depends(get_current_active_user),
    session_repo: RefreshSessionRepository = Depends(get_refresh_session_repo),
):
    await session_repo.revoke_all_for_user(str(current_user.id))
    return None


@router.get("/me", response_model=UserDB, summary="Get currently authenticated user")
async def get_me(current_user: UserDB = Depends(get_current_active_user)):
    return current_user
