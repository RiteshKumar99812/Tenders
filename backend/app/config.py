from typing import List, Optional
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    env: str = "production"

    database_hostname: str = "localhost"
    database_port: str = "5432"
    database_password: str = ""
    database_name: str = "tenderlens"
    database_username: str = "postgres"
    database_url: Optional[str] = None

    secret_key: str
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 120

    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"

    otp_expire_minutes: int = 10
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 60
    reset_token_expire_minutes: int = 15
    reset_max_attempts: int = 5
    login_recaptcha_threshold: int = 3
    recaptcha_secret_key: Optional[str] = None

    smtp_host: Optional[str] = None
    smtp_port: int = 587
    smtp_user: Optional[str] = None
    smtp_password: Optional[str] = None
    email_from: str = "no-reply@tenderlens.local"
    smtp_use_tls: bool = True

    seed_demo: bool = False

    gemini_api_key: Optional[str] = None
    gemini_model: str = "gemini-3.8-flash"
    groq_api_key: Optional[str] = None
    groq_model: str = "openai/gpt-oss-120b"

    tinyfish_api_key: Optional[str] = None
    tinyfish_api_url: str = "https://agent.tinyfish.ai/v1/automation/run"
    verification_mode: str = "live"
    verification_cache_ttl_hours: int = 24
    verification_max_runs_per_eval: int = 15

    storage_dir: str = "storage"
    max_upload_size_mb: int = 10
    expiry_alert_days: str = "60,30,7,0"

    @field_validator("secret_key")
    @classmethod
    def validate_secret_key(cls, v: str) -> str:
        if not v or not v.strip() or len(v.strip()) < 16:
            raise ValueError(
                "SECRET_KEY environment variable is required and must be at least 16 characters."
            )
        return v.strip()

    @field_validator("verification_mode")
    @classmethod
    def validate_verification_mode(cls, v: str) -> str:
        mode = (v or "live").strip().lower()
        if mode not in ("live", "demo"):
            raise ValueError("VERIFICATION_MODE must be 'live' or 'demo'.")
        return mode

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip().rstrip("/") for o in self.frontend_url.split(",") if o.strip()]

    @property
    def is_local(self) -> bool:
        return self.env.strip().lower() in ("local", "dev", "development")

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
