import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "CropGuard AI"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    FRONTEND_ORIGIN: str = "http://localhost:5173"

    SECRET_KEY: str = "cropguard-dev-secret-key-change-in-production-9f4a21c8"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    RESET_TOKEN_EXPIRE_MINUTES: int = 30

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'cropguard.db').as_posix()}"

    CROPGUARD_MODEL_PATH: str = ""
    CROPGUARD_CLASS_MAP_PATH: str = ""
    CROPGUARD_PEST_MODEL_PATH: str = ""
    CROPGUARD_PEST_CLASS_MAP_PATH: str = ""
    CONFIDENCE_THRESHOLD: float = 0.65
    MAX_UPLOAD_SIZE_MB: int = 10

    OPENWEATHER_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@cropguard-ai.example"

    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    REPORTS_DIR: Path = BASE_DIR / "generated_reports"


settings = Settings()
render_url = os.getenv("RENDER_EXTERNAL_URL", "").strip()
if render_url and settings.FRONTEND_ORIGIN == "http://localhost:5173":
    settings.FRONTEND_ORIGIN = render_url

if settings.DATABASE_URL.startswith("postgres://"):
    settings.DATABASE_URL = settings.DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif settings.DATABASE_URL.startswith("postgresql://") and "+psycopg" not in settings.DATABASE_URL:
    settings.DATABASE_URL = settings.DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)

settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
