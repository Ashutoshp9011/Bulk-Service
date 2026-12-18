from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Union
import hashlib
import uuid

import bcrypt
from fastapi import HTTPException, status
from jose import JWTError, jwt

from app.config import settings

ALGORITHM = "HS256"


def _create_token(
    subject: Union[str, Any],
    token_type: str,
    expires_delta: timedelta,
    extra_claims: Optional[Dict[str, Any]] = None,
) -> str:
    now = datetime.now(timezone.utc)
    to_encode: Dict[str, Any] = {
        "sub": str(subject),
        "type": token_type,
        "iat": now,
        "exp": now + expires_delta,
        "jti": str(uuid.uuid4()),
    }
    if extra_claims:
        to_encode.update(extra_claims)
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=ALGORITHM)


def create_access_token(
    subject: Union[str, Any], expires_delta: Optional[timedelta] = None
) -> str:
    delta = expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_MINUTES)
    return _create_token(subject=subject, token_type="access", expires_delta=delta)


def create_refresh_token(
    subject: Union[str, Any], expires_delta: Optional[timedelta] = None
) -> str:
    delta = expires_delta or timedelta(days=settings.REFRESH_TOKEN_DAYS)
    return _create_token(subject=subject, token_type="refresh", expires_delta=delta)


def decode_token(token: str, expected_type: Optional[str] = "access") -> Dict[str, Any]:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[ALGORITHM])
    except JWTError:
        raise credentials_exception

    user_id = payload.get("sub")
    token_type = payload.get("type")
    if not user_id or (expected_type and token_type != expected_type):
        raise credentials_exception
    return payload


def verify_token(token: str, expected_type: str = "access") -> str:
    payload = decode_token(token, expected_type=expected_type)
    return str(payload["sub"])


def hash_token(token: str) -> str:
    """Deterministic SHA-256 hex digest for storing refresh tokens safely in DB."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(
        plain_password.encode("utf-8"), hashed_password.encode("utf-8")
    )


def get_password_hash(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
