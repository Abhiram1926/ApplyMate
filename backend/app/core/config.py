"""Application settings.

All configuration comes from environment variables (or a local `.env` file).
Nothing secret is hardcoded: only safe development defaults, and production
refuses to start with them (see `check_production_safety`).
"""

import re
from functools import lru_cache

from pydantic import ValidationError, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_JWT_SECRET = "dev-only-insecure-secret-change-me"
# Characters that copy/paste silently adds: zero-width space/joiners, BOM, no-break space.
INVISIBLE_CHARACTERS = re.compile("[\u200b\u200c\u200d\u2060\ufeff\u00a0]")


class Settings(BaseSettings):
    # str_strip_whitespace: a value pasted into a hosting dashboard with a stray space still works.
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore", str_strip_whitespace=True)

    # --- General ---
    APP_NAME: str = "ApplyMate API"
    ENVIRONMENT: str = "development"  # development | test | production
    API_V1_PREFIX: str = "/api/v1"
    ENABLE_API_DOCS: bool = True  # /docs and /redoc; set False to hide them in production

    # --- Database ---
    # Format: postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE
    DATABASE_URL: str = "postgresql+psycopg://applymate:applymate@localhost:5432/applymate"
    # Optional separate database for tests. If empty, tests use DATABASE_URL in an isolated schema.
    TEST_DATABASE_URL: str | None = None

    # Seconds to wait for a new database connection. Serverless + Neon: a suspended database
    # needs a moment to wake up, so production on Vercel uses a longer value (e.g. 10).
    DB_CONNECT_TIMEOUT: int = 3

    # --- CORS: which browser origins may call this API (comma-separated) ---
    # Stored as a plain string because pydantic-settings would try to parse a list[str] as JSON.
    CORS_ORIGINS: str = "http://localhost:5173"

    # --- Authentication ---
    JWT_SECRET_KEY: str = DEV_JWT_SECRET
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    # "Remember me" on the user login keeps you signed in this long (stored in localStorage).
    REMEMBER_ME_EXPIRE_DAYS: int = 30
    # Admin sessions are shorter: 30 minutes, or 8 hours with "Remember me".
    ADMIN_TOKEN_EXPIRE_MINUTES: int = 30
    ADMIN_REMEMBER_ME_EXPIRE_HOURS: int = 8
    # Password-reset links: how long they work, and the page that opens them.
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    FRONTEND_URL: str = "http://localhost:5173"
    # Optional e-mail for password-reset links. Empty SMTP_HOST = no e-mail (admins create links instead).
    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USERNAME: str | None = None
    SMTP_PASSWORD: str | None = None
    SMTP_FROM: str | None = None
    SMTP_USE_TLS: bool = True

    # --- Limits ---
    MAX_REQUEST_BODY_BYTES: int = 6 * 1024 * 1024  # whole request (multipart overhead included)
    MAX_RESUME_BYTES: int = 5 * 1024 * 1024
    MAX_RESUME_PAGES: int = 10
    RATE_LIMIT_ENABLED: bool = True
    # Header holding the real client IP when running behind a trusted proxy ("x-real-ip" on Vercel).
    # Leave empty when clients connect directly: otherwise they could fake their IP.
    TRUSTED_CLIENT_IP_HEADER: str | None = None
    AUTH_RATE_LIMIT_PER_MINUTE: int = 10  # per IP, login/register
    AI_RATE_LIMIT_PER_MINUTE: int = 10  # per user, all AI endpoints

    # --- Gemini AI ---
    GEMINI_API_KEY: str | None = None
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    # Backup model, used only when GEMINI_MODEL is overloaded (Google 500/502/503/504) after our retries.
    # A different model runs on separate capacity, so it usually answers. Empty = no backup.
    GEMINI_FALLBACK_MODEL: str | None = "gemini-3.5-flash"
    GEMINI_TIMEOUT_SECONDS: int = 60
    GEMINI_EMBEDDING_MODEL: str = "gemini-embedding-001"
    AI_MAX_INPUT_CHARS: int = 24000  # cap on resume/JD text sent to the model (cost + token control)
    # Cost guard: max AI tokens per user per day (resets at midnight UTC). 0 = no limit.
    AI_DAILY_TOKEN_LIMIT_PER_USER: int = 300_000

    # --- Logging ---
    REQUEST_LOGGING_ENABLED: bool = True  # one row per API request in request_logs (admin API Monitoring)
    LOG_RETENTION_DAYS: int = 30  # request_logs and system_logs older than this are pruned
    LOG_LEVEL: str = "INFO"
    LOG_FORMAT: str = "text"  # "text" for humans (development), "json" for log platforms (production)

    @field_validator("DATABASE_URL", "TEST_DATABASE_URL")
    @classmethod
    def use_psycopg_driver(cls, value: str | None) -> str | None:
        """Accept the connection string the way people actually paste it, then normalise it.

        - Neon's "psql" snippet (psql 'postgresql://...') and surrounding quotes/spaces are removed.
        - Hosts (Render, Railway, Neon) give 'postgres://' or 'postgresql://' URLs;
          SQLAlchemy needs the driver name: 'postgresql+psycopg://'.
        The error message never contains the value: it includes the password.
        """
        if not value:
            return value
        value = re.sub(r"^psql\s+", "", value.strip()).strip().strip("'\"").strip()
        if value.startswith(("postgres://", "postgresql://")):
            value = "postgresql+psycopg://" + value.split("://", 1)[1]
        if not value.startswith("postgresql+psycopg://"):
            raise ValueError("must be a PostgreSQL connection string starting with postgresql:// (copy Neon's 'Connection string', not the psql command)")
        return value

    @field_validator("GEMINI_API_KEY")
    @classmethod
    def clean_api_key(cls, value: str | None) -> str | None:
        """Remove invisible characters that copy/paste can add (zero-width spaces, BOM, NBSP).
        HTTP headers must be ASCII: one hidden character makes EVERY AI request fail."""
        if value is None:
            return None
        value = INVISIBLE_CHARACTERS.sub("", value).strip()
        return value or None

    @property
    def gemini_key_valid(self) -> bool:
        """A usable key is printable ASCII without spaces (checked without ever printing it)."""
        key = self.GEMINI_API_KEY
        return bool(key) and key.isascii() and key.isprintable() and " " not in key

    @property
    def cors_origins_list(self) -> list[str]:
        """'a, b' -> ['a', 'b']"""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    @model_validator(mode="after")
    def check_production_safety(self):
        if self.is_production:
            if self.JWT_SECRET_KEY == DEV_JWT_SECRET or len(self.JWT_SECRET_KEY) < 32:
                raise ValueError("JWT_SECRET_KEY must be set to a random value of at least 32 characters in production")
            if any("localhost" in origin for origin in self.cors_origins_list):
                raise ValueError("CORS_ORIGINS must not contain localhost in production")
        return self


class ConfigurationError(RuntimeError):
    """Invalid settings, described WITHOUT their values (they may be secrets)."""


@lru_cache
def get_settings() -> Settings:
    """Create the Settings object once and reuse it (lru_cache = remember the result).

    Pydantic's own error message includes the input values, which would print database
    passwords and API keys into the hosting provider's logs. We report names and reasons only.
    """
    try:
        return Settings()
    except ValidationError as exc:
        problems = "; ".join(f"{'.'.join(str(part) for part in error['loc']) or 'settings'}: {error['msg']}" for error in exc.errors())
        raise ConfigurationError(f"Invalid configuration: {problems}") from None  # from None: no chained traceback with values
