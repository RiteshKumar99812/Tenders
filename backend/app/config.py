from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Matches Sociall repository configuration fields
    database_hostname: str = "localhost"
    database_port: str = "5432"
    database_password: str = "postgres"
    database_name: str = "tenderlens"
    database_username: str = "postgres"
    secret_key: str = "tenderlens-dev-secret-change-in-production-9f8a7b6c5d4e3f2a"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 120

    # Optional explicit DATABASE_URL override (PostgreSQL or local dev SQLite)
    database_url: Optional[str] = None

    # Multi-AI model provider keys (optional; Local NLP/Rule engine works offline)
    openai_api_key: Optional[str] = None
    gemini_api_key: Optional[str] = None
    default_ai_provider: str = "auto"  # "auto" | "gemini" | "openai" | "local"

    # Storage directory for uploaded NITs, vendor docs, and evidence screenshots
    storage_dir: str = "storage"

    # Document expiry alert thresholds (days remaining)
    expiry_alert_days: int = 60

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
