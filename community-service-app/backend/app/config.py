import re
from pathlib import Path
from typing import List, Optional, Sequence

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_DIR / ".env"

DEV_ENVIRONMENTS = {"development", "dev", "local", "test"}
WEAK_JWT_SECRETS = {
    "change_this_to_a_long_random_secret",
    "secret",
    "changeme",
    "password",
    "jwt_secret",
    "dev-secret",
    "development",
    "your_jwt_secret",
}
MIN_PRODUCTION_JWT_SECRET_LENGTH = 32
MOCK_CLIENT_ID_PATTERN = re.compile(
    r"(?:^|[._-])(mock|test|example|placeholder|dummy|fake|localhost)(?:[._-]|$)|(?:^|[._-])your(?:[._-]|$)",
    re.IGNORECASE,
)


def validate_runtime_security_settings(
    environment: str,
    jwt_secret: str,
    cors_origins: List[str],
    google_client_ids: Optional[Sequence[str]] = None,
) -> None:
    """Reject insecure auth and CORS settings outside local/development environments."""
    normalized_env = environment.strip().lower()
    if normalized_env in DEV_ENVIRONMENTS:
        return

    cleaned_secret = jwt_secret.strip()
    lower_secret = cleaned_secret.lower()
    if (
        len(cleaned_secret) < MIN_PRODUCTION_JWT_SECRET_LENGTH
        or lower_secret in WEAK_JWT_SECRETS
        or "change_this" in lower_secret
        or lower_secret.startswith("your_")
    ):
        raise ValueError(
            "Invalid production configuration: JWT_SECRET must be a strong, non-default "
            f"secret of at least {MIN_PRODUCTION_JWT_SECRET_LENGTH} characters."
        )

    if not cors_origins:
        raise ValueError(
            "Invalid production configuration: CORS_ORIGINS must specify at least one explicit origin."
        )
    if "*" in cors_origins:
        raise ValueError(
            "Invalid production configuration: CORS_ORIGINS cannot contain wildcard '*'."
        )
    client_ids = [client_id.strip() for client_id in (google_client_ids or [])]
    if not client_ids or any(
        not client_id or MOCK_CLIENT_ID_PATTERN.search(client_id)
        for client_id in client_ids
    ):
        raise ValueError(
            "Invalid production configuration: GOOGLE_ALLOWED_CLIENT_IDS must contain "
            "real, non-placeholder client IDs."
        )

class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    APP_NAME: str = "Community"
    API_BASE_URL: str
    
    MONGODB_URI: str
    MONGODB_DATABASE: str
    MONGODB_SERVER_SELECTION_TIMEOUT_MS: int = 5000
    MONGODB_CONNECT_TIMEOUT_MS: int = 5000
    MONGODB_SOCKET_TIMEOUT_MS: int = 10000
    
    GOOGLE_WEB_CLIENT_ID: str
    GOOGLE_ANDROID_CLIENT_ID: str
    GOOGLE_IOS_CLIENT_ID: str
    GOOGLE_ALLOWED_CLIENT_IDS: str
    
    JWT_SECRET: str
    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 30
    
    RATE_LIMIT_WINDOW_SECONDS: int = 60
    RATE_LIMIT_AUTH_MAX_REQUESTS: int = 15
    RATE_LIMIT_WRITE_MAX_REQUESTS: int = 60
    RATE_LIMIT_READ_MAX_REQUESTS: int = 120
    TRUST_PROXY_HEADERS: bool = False
    
    CORS_ORIGINS: str
    
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore"
    )
    
    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        
    @property
    def google_allowed_client_ids_list(self) -> List[str]:
        return [client_id.strip() for client_id in self.GOOGLE_ALLOWED_CLIENT_IDS.split(",") if client_id.strip()]

    @model_validator(mode="after")
    def validate_production_security(self) -> "Settings":
        validate_runtime_security_settings(
            environment=self.ENVIRONMENT,
            jwt_secret=self.JWT_SECRET,
            cors_origins=self.cors_origins_list,
            google_client_ids=self.google_allowed_client_ids_list,
        )
        return self

settings = Settings()
