from __future__ import annotations

import json
import os
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    APP_NAME: str = "NutriBalance API"
    APP_ENV: Literal["development", "staging", "production", "test"] = "development"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"
    CORS_ALLOW_ORIGINS: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    # Database
    DATABASE_URL: str = "sqlite:///./nutribalance_dev.db"
    AUTO_BOOTSTRAP_DB: bool = True
    DB_ECHO: bool = False
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20

    # Redis & Celery
    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"
    CELERY_TASK_ALWAYS_EAGER: bool = True

    # Auth & Security
    JWT_SECRET_KEY: str = "dev-only-insecure-change-in-production-32bytes"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    EMAIL_VERIFICATION_EXPIRE_HOURS: int = 24
    SIGNED_URL_SECRET_KEY: str = "dev-only-url-secret-change-in-production-32b"
    SIGNED_URL_EXPIRE_SECONDS: int = 300
    USE_COOKIE_AUTH: bool = False
    COOKIE_SECURE: bool = True
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"
    RATE_LIMIT_PER_MINUTE: int = 120
    AUTH_RATE_LIMIT_PER_MINUTE: int = 15
    MAX_JSON_BODY_BYTES: int = 1_048_576  # 1 MB
    MAX_UPLOAD_BYTES: int = 10_485_760  # 10 MB

    # Storage
    STORAGE_BACKEND: Literal["local", "s3"] = "local"
    S3_ENDPOINT_URL: str | None = None
    S3_BUCKET_NAME: str = "nutribalance-private-scans"
    S3_ACCESS_KEY_ID: str | None = None
    S3_SECRET_ACCESS_KEY: str | None = None
    S3_REGION: str = "ap-southeast-3"
    LOCAL_STORAGE_PATH: str = "./local_storage"
    IMAGE_RETENTION_DAYS: int = 30

    # AI Providers
    AI_VISION_PROVIDER: Literal["mock", "openai", "anthropic", "gemini", "ollama"] = "mock"
    AI_EXPLANATION_PROVIDER: Literal["template", "openai", "anthropic", "gemini"] = "template"
    AI_REQUEST_TIMEOUT_SECONDS: int = 60
    VISION_API_KEY: str | None = None
    VISION_MODEL_NAME: str | None = None
    LLM_API_KEY: str | None = None
    LLM_MODEL_NAME: str | None = None
    # Ollama vision lokal (tidak memerlukan API key): OLLAMA_HOST=http://localhost:11434
    OLLAMA_HOST: str = "http://localhost:11434"
    OLLAMA_VISION_MODEL: str = "qwen2.5vl:3b"

    @field_validator("DATABASE_URL", mode="after")
    @classmethod
    def adjust_database_url_for_serverless(cls, value: str) -> str:
        # Vercel Functions have a read-only deployment bundle; only /tmp is writable.
        if os.environ.get("VERCEL") and value.startswith("sqlite:///./"):
            return "sqlite:////tmp/nutribalance.db"
        if value.startswith("postgres://"):
            return "postgresql+psycopg://" + value[len("postgres://") :]
        if value.startswith("postgresql://"):
            return "postgresql+psycopg://" + value[len("postgresql://") :]
        return value

    @field_validator("LOCAL_STORAGE_PATH", mode="after")
    @classmethod
    def adjust_storage_path_for_serverless(cls, value: str) -> str:
        if os.environ.get("VERCEL") and not value.startswith("/tmp"):
            return "/tmp/nutribalance_storage"
        return value

    @field_validator("CORS_ALLOW_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return []
            if raw.startswith("["):
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, list):
                        return [str(o).strip() for o in parsed if str(o).strip()]
                except Exception:
                    pass
            return [origin.strip() for origin in raw.split(",") if origin.strip()]
        return value

    def validate_production_safety(self) -> None:
        """Reject unsafe placeholder secrets when running in production or staging."""
        if self.APP_ENV in {"production", "staging"}:
            if "change" in self.JWT_SECRET_KEY.lower() or len(self.JWT_SECRET_KEY) < 32:
                raise RuntimeError("Insecure JWT_SECRET_KEY configured for non-dev environment.")
            if (
                "change" in self.SIGNED_URL_SECRET_KEY.lower()
                or len(self.SIGNED_URL_SECRET_KEY) < 32
            ):
                raise RuntimeError(
                    "Insecure SIGNED_URL_SECRET_KEY configured for non-dev environment."
                )
            if "*" in self.CORS_ALLOW_ORIGINS:
                raise RuntimeError("Wildcard CORS origin is forbidden in production.")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
