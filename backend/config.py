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


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached configuration loaded from backend/.env and environment variables."""
    api_key = os.getenv("ADAPTION_API_KEY", "").strip()
    model = os.getenv("ADAPTION_MODEL", "qwen3.8-27b").strip() or "qwen3.8-27b"
    base_url = (
        os.getenv("ADAPTION_BASE_URL", "https://api.prod.adaptionlabs.ai").strip().rstrip("/")
        or "https://api.prod.adaptionlabs.ai"
    )
    raw_timeout = os.getenv("ADAPTION_TIMEOUT_SECONDS", "120").strip()
    try:
        timeout_seconds = max(5.0, float(raw_timeout))
    except ValueError:
        timeout_seconds = 120.0

    return Settings(
        adaption_api_key=api_key,
        adaption_model=model,
        adaption_base_url=base_url,
        adaption_timeout_seconds=timeout_seconds,
    )
