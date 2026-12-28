from typing import Any, Dict, Optional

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


async def resolve_membership_identity(
    user_db: UserDB,
    member_repo: SocietyMemberRepository,
) -> UserDB:
    user_db.is_coordinator = False
    user_db.society_id = None
    if user_db.role == UserRole.resident:
        memberships = await member_repo.get_by_user(str(user_db.id))
        if len(memberships) == 1 and memberships[0].get("society_id"):
            membership = memberships[0]
            user_db.society_id = str(membership["society_id"])
            user_db.is_coordinator = membership.get("is_coordinator") is True
    return user_db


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

    return await resolve_membership_identity(UserDB(**user), member_repo)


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


async def require_society_member(
    current_user: UserDB,
    society_id: str,
    member_repo: SocietyMemberRepository,
) -> Dict[str, Any]:
    if current_user.role != UserRole.resident:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Resident access required",
        )
    membership = await member_repo.get_membership(society_id, str(current_user.id))
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Society membership required",
        )
    return membership


async def require_society_coordinator(
    current_user: UserDB,
    society_id: str,
    member_repo: SocietyMemberRepository,
) -> Dict[str, Any]:
    membership = await require_society_member(current_user, society_id, member_repo)
    if membership.get("is_coordinator") is not True:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Coordinator privileges required for this society",
        )
    return membership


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
