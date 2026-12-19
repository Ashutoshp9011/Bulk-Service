from typing import Optional

from bson import ObjectId
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.repositories import (
    SocietyMemberRepository,
    UserRepository,
    get_society_member_repo,
    get_user_repo,
)
from app.schemas.user import UserDB, UserRole
from app.security.jwt import verify_token

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str = "Not authenticated") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    user_repo: UserRepository = Depends(get_user_repo),
    member_repo: SocietyMemberRepository = Depends(get_society_member_repo),
) -> UserDB:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise _unauthorized("Authentication credentials were not provided")

    user_id = verify_token(credentials.credentials, expected_type="access")
    if not ObjectId.is_valid(user_id):
        raise _unauthorized("Could not validate credentials")

    user = await user_repo.get_by_id(user_id)
    if not user:
        raise _unauthorized("User account no longer exists")

    user_db = UserDB(**user)

    # Resolve coordinator permission and society binding from database memberships
    if user_db.role == UserRole.resident:
        memberships = await member_repo.get_by_user(user_id)
        if memberships:
            coord_membership = next(
                (m for m in memberships if m.get("is_coordinator")), None
            )
            if coord_membership:
                user_db.is_coordinator = True
                if not user_db.society_id and coord_membership.get("society_id"):
                    user_db.society_id = str(coord_membership["society_id"])
            elif not user_db.society_id and memberships[0].get("society_id"):
                user_db.society_id = str(memberships[0]["society_id"])

    return user_db


async def get_current_active_user(
    current_user: UserDB = Depends(get_current_user),
) -> UserDB:
    if current_user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Inactive or suspended user account",
        )
    return current_user


async def require_resident(
    current_user: UserDB = Depends(get_current_active_user),
) -> UserDB:
    if current_user.role != UserRole.resident:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Resident access required",
        )
    return current_user


async def require_coordinator(
    current_user: UserDB = Depends(get_current_active_user),
) -> UserDB:
    if current_user.role != UserRole.resident or not current_user.is_coordinator:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Coordinator privileges required",
        )
    return current_user


async def require_vendor(
    current_user: UserDB = Depends(get_current_active_user),
) -> UserDB:
    if current_user.role != UserRole.vendor:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vendor access required",
        )
    return current_user


async def require_verified_vendor(
    current_user: UserDB = Depends(require_vendor),
) -> UserDB:
    if not current_user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Verified vendor status required",
        )
    return current_user
