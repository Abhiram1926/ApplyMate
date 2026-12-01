"""Application settings.

All configuration comes from environment variables (or a local `.env` file).
Nothing secret is hardcoded here — only safe development defaults.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Tell pydantic-settings to also read a `.env` file next to where the app runs.
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- General ---
    APP_NAME: str = "ApplyMate API"
    ENVIRONMENT: str = "development"  # development | test | production
    API_V1_PREFIX: str = "/api/v1"

    # --- Database ---
    # Format: postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE
    DATABASE_URL: str = "postgresql+psycopg://applymate:applymate@localhost:5432/applymate"
    # Optional separate database for tests. If empty, tests use DATABASE_URL in an isolated schema.
    TEST_DATABASE_URL: str | None = None

    # --- CORS: which browser origins may call this API ---
    # In .env write a comma-separated list, e.g. http://localhost:5173,https://applymate.vercel.app
    # Stored as a plain string because pydantic-settings would try to parse a list[str] as JSON.
    CORS_ORIGINS: str = "http://localhost:5173"

    @property
    def cors_origins_list(self) -> list[str]:
        """'a, b' -> ['a', 'b']"""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Create the Settings object once and reuse it (lru_cache = remember the result)."""
    return Settings()
