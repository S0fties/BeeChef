from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path
from typing import Literal


class Settings(BaseSettings):
    DATABASE_URL: str
    TEST_DATABASE_URL: str | None = None

    # --- APP ---
    ENVIRONMENT: str = "development"
    RATE_LIMIT_ENABLED: bool = True
    SEED_ON_STARTUP: bool = True

    # --- DATABASE POOL ---
    DB_POOL_SIZE: int = 8
    DB_MAX_OVERFLOW: int = 12
    DB_POOL_TIMEOUT: int = 30
    DB_POOL_RECYCLE: int = 1800

    # --- SECURITY ---
    SECRET_KEY: str 
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int 

    # --- CORS ---
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

     # --- STORAGE & UPLOAD ---
    UPLOAD_DIR: Path = Path(__file__).resolve().parent.parent.parent / "uploads"
    MAX_FILE_SIZE_MB: int = 10
    ALLOWED_IMAGE_TYPES: list[str] = ["image/jpeg", "image/png", "image/webp"]
    # Photos per meal post. Each one is stored in the database and moderated,
    # so the cap keeps request size, storage and moderation calls bounded.
    MAX_POST_IMAGES: int = 4
    # Gemini model that checks post photos before they are published (uses GEMINI_API_KEY).
    MODERATION_MODEL: str = "gemini-3.5-flash-lite"

    # --- GEMINI / VERTEX AI ---
    GEMINI_API_KEY: str | None = None
    # On GCP (Compute Engine / Cloud Run), set True to use Vertex AI + ADC instead of GEMINI_API_KEY.
    GOOGLE_GENAI_USE_VERTEXAI: bool = False
    GOOGLE_CLOUD_PROJECT: str | None = None
    GOOGLE_CLOUD_LOCATION: str = "global"

    # --- RECEIPT SCANNING ---
    # Free-tier Gemini model. Use "gemini-3.8-flash" for better accuracy (lower daily quota).
    RECEIPT_MODEL: str = "gemini-3.5-flash-lite"
    RECEIPT_MAX_CANDIDATES: int = 60
    # Receipt photos live in private_receipts/<household_id>/ (outside public /uploads)
    # only while a scan is in progress; deleted when the flow ends or after RECEIPT_TTL_MINUTES.
    RECEIPT_TTL_MINUTES: int = 60
    PRIVATE_RECEIPT_DIR: Path = Path(__file__).resolve().parent.parent.parent / "private_receipts"

    # --- RECIPE GENERATION (UC: generate / review recipes) ---
    # Which AI provider is tried first. The other one is the backup, if its key is set.
    RECIPE_PROVIDER: Literal["groq", "gemini"] = "groq"
    # Gemini (uses GEMINI_API_KEY)
    RECIPE_MODEL: str = "gemini-3.8-flash"
    RECIPE_FALLBACK_MODEL: str | None = "gemini-3.5-flash-lite"
    # Groq free tier (https://console.groq.com/keys). Both models support strict JSON output
    # and have separate rate limits, so the second one is used when the first is busy.
    GROQ_API_KEY: str | None = None
    GROQ_RECIPE_MODEL: str = "openai/gpt-oss-120b"
    GROQ_RECIPE_FALLBACK_MODEL: str | None = "openai/gpt-oss-20b"
    # Upper bound for one answer (3 recipes). The free tier allows ~8K tokens per minute
    # per model, prompt included, so keep this modest.
    GROQ_MAX_COMPLETION_TOKENS: int = 4500
    
    @property
    def RECEIPT_DIR(self) -> Path:
        return self.PRIVATE_RECEIPT_DIR

    model_config = SettingsConfigDict(
        env_file=(".env"),
        extra="ignore",
    )


settings = Settings()