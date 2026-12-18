from dataclasses import dataclass
from functools import lru_cache
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"

# Load backend/.env without overriding already-set process environment variables
load_dotenv(dotenv_path=ENV_PATH, override=False)


@dataclass(frozen=True)
class Settings:
    adaption_api_key: str
    adaption_model: str
    adaption_base_url: str
    adaption_timeout_seconds: float
    database_url: str
    jwt_secret_key: str
    jwt_algorithm: str
    jwt_access_token_expire_minutes: int
    supabase_url: str
    supabase_service_role_key: str
    supabase_storage_bucket: str
    supabase_signed_url_ttl_seconds: int


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached configuration loaded from backend/.env and environment variables."""
    api_key = os.getenv("ADAPTION_API_KEY", "").strip()
    model = os.getenv("ADAPTION_MODEL", "deepseek-v4.1-flash-1017").strip() or "deepseek-v4.1-flash-1017"
    base_url = (
        os.getenv("ADAPTION_BASE_URL", "https://api.prod.adaptionlabs.ai").strip().rstrip("/")
        or "https://api.prod.adaptionlabs.ai"
    )
    raw_timeout = os.getenv("ADAPTION_TIMEOUT_SECONDS", "120").strip()
    try:
        timeout_seconds = max(5.0, float(raw_timeout))
    except ValueError:
        timeout_seconds = 120.0
    database_url = os.getenv("DATABASE_URL", "").strip()
    jwt_secret_key = os.getenv("JWT_SECRET_KEY", "").strip()
    jwt_algorithm = os.getenv("JWT_ALGORITHM", "HS256").strip() or "HS256"
    raw_expire = os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "1440").strip()
    try:
        jwt_expire_minutes = max(5, int(raw_expire))
    except ValueError:
        jwt_expire_minutes = 1440

    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    supabase_service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    supabase_storage_bucket = (
        os.getenv("SUPABASE_STORAGE_BUCKET", "briefready-deliveries").strip()
        or "briefready-deliveries"
    )
    raw_ttl = os.getenv("SUPABASE_SIGNED_URL_TTL_SECONDS", "300").strip()
    try:
        supabase_signed_url_ttl = max(30, min(3600, int(raw_ttl)))
    except ValueError:
        supabase_signed_url_ttl = 300

    return Settings(
        adaption_api_key=api_key,
        adaption_model=model,
        adaption_base_url=base_url,
        adaption_timeout_seconds=timeout_seconds,
        database_url=database_url,
        jwt_secret_key=jwt_secret_key,
        jwt_algorithm=jwt_algorithm,
        jwt_access_token_expire_minutes=jwt_expire_minutes,
        supabase_url=supabase_url,
        supabase_service_role_key=supabase_service_role_key,
        supabase_storage_bucket=supabase_storage_bucket,
        supabase_signed_url_ttl_seconds=supabase_signed_url_ttl,
    )
