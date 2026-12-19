from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

BACKEND_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BACKEND_DIR / ".env"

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

settings = Settings()
