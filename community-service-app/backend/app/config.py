from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    APP_NAME: str = "Community"
    API_BASE_URL: str
    
    MONGODB_URI: str
    MONGODB_DATABASE: str
    
    GOOGLE_WEB_CLIENT_ID: str
    GOOGLE_ANDROID_CLIENT_ID: str
    GOOGLE_IOS_CLIENT_ID: str
    GOOGLE_ALLOWED_CLIENT_IDS: str
    
    JWT_SECRET: str
    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 30
    
    CORS_ORIGINS: str
    
    model_config = SettingsConfigDict(
        env_file=".env",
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
