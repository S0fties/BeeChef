"""Shared Google GenAI client factory supporting both API keys and Vertex AI (ADC)."""

from dataclasses import dataclass

from google import genai
from google.genai import types

from app.core.config import settings


@dataclass(frozen=True)
class GeminiClientConfig:
    """Hashable snapshot of Gemini auth settings (safe to use as lru_cache key)."""

    use_vertexai: bool = False
    api_key: str | None = None
    project: str | None = None
    location: str = "global"

    @property
    def is_configured(self) -> bool:
        if self.use_vertexai:
            return bool(self.project)
        return bool(self.api_key)


def get_gemini_client_config() -> GeminiClientConfig:
    return GeminiClientConfig(
        use_vertexai=settings.GOOGLE_GENAI_USE_VERTEXAI,
        api_key=settings.GEMINI_API_KEY,
        project=settings.GOOGLE_CLOUD_PROJECT,
        location=settings.GOOGLE_CLOUD_LOCATION,
    )


def create_gemini_client(
    config: GeminiClientConfig,
    *,
    timeout_ms: int,
) -> genai.Client:
    http_options = types.HttpOptions(timeout=timeout_ms)
    if config.use_vertexai:
        return genai.Client(
            vertexai=True,
            project=config.project,
            location=config.location,
            http_options=http_options,
        )
    return genai.Client(
        api_key=config.api_key,
        http_options=http_options,
    )
