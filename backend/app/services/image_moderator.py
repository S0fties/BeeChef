"""Photo moderation for meal posts, backed by Google Gemini.

BeeChef is a family app, so every post photo is checked before it is stored.
Two layers decide: Gemini's own safety filters, set to their strictest level,
and the model's answer to whether the photo suits a family cooking app.
Anything that cannot be checked counts as an error, never as an approval.
"""

import logging
from functools import lru_cache
from typing import Protocol

from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.core.config import settings
from app.services.gemini_client import (
    GeminiClientConfig,
    create_gemini_client,
    get_gemini_client_config,
)

logger = logging.getLogger(__name__)


class ImageModerationError(Exception):
    """The photo could not be checked (service down, quota, unreadable answer)."""


class ImageModerator(Protocol):
    def is_safe(self, image_bytes: bytes, mime_type: str) -> bool: ...


class ModerationVerdict(BaseModel):
    safe: bool
    reason: str | None = None


SYSTEM_PROMPT = """You review photos shared on BeeChef, a family cooking app that children also use.
Mark a photo as unsafe if it shows any of: nudity or sexual content, graphic violence, gore or
serious injury, weapons used to threaten, drugs or drug use, hate symbols, self-harm, or other
disturbing content. Food, raw meat or fish, kitchens, groceries and people cooking or eating are
safe. When unsure, mark the photo as unsafe. Give a short reason only when it is unsafe."""

_STRICT = types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE
SAFETY_SETTINGS = [
    types.SafetySetting(category=category, threshold=_STRICT)
    for category in (
        types.HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
        types.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
        types.HarmCategory.HARM_CATEGORY_HARASSMENT,
        types.HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    )
]

# Gemini stops with one of these when its filters catch the content.
_BLOCKED_FINISH_REASONS = {
    types.FinishReason.SAFETY,
    types.FinishReason.IMAGE_SAFETY,
    types.FinishReason.PROHIBITED_CONTENT,
    types.FinishReason.BLOCKLIST,
    types.FinishReason.SPII,
}


def _blocked_by_filters(response) -> bool:
    feedback = getattr(response, "prompt_feedback", None)
    if feedback is not None and feedback.block_reason:
        return True
    return any(
        candidate.finish_reason in _BLOCKED_FINISH_REASONS
        for candidate in (getattr(response, "candidates", None) or [])
    )


class GeminiImageModerator:
    def __init__(
        self,
        api_key: str | None = None,
        model: str = "",
        client=None,
        *,
        client_config: GeminiClientConfig | None = None,
    ) -> None:
        config = client_config or GeminiClientConfig(api_key=api_key)
        self._client = client or create_gemini_client(config, timeout_ms=30_000)
        self._model = model

    def is_safe(self, image_bytes: bytes, mime_type: str) -> bool:
        try:
            response = self._client.models.generate_content(
                model=self._model,
                contents=[
                    types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                    "Is this photo safe to show on BeeChef?",
                ],
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_PROMPT,
                    response_mime_type="application/json",
                    response_schema=ModerationVerdict,
                    safety_settings=SAFETY_SETTINGS,
                    temperature=0,
                ),
            )
        except errors.APIError as exc:
            logger.warning("Gemini moderation failed: %s %s", exc.code, exc.message)
            raise ImageModerationError("The moderation service returned an error.") from exc
        except Exception as exc:  # timeouts and network errors from the HTTP layer
            logger.warning("Gemini moderation unreachable: %s", exc)
            raise ImageModerationError("The moderation service could not be reached.") from exc

        if _blocked_by_filters(response):
            return False

        verdict = response.parsed
        if not isinstance(verdict, ModerationVerdict):
            try:
                verdict = ModerationVerdict.model_validate_json(response.text or "")
            except ValidationError as exc:
                logger.warning("Gemini moderation returned unparseable output: %s", exc)
                raise ImageModerationError(
                    "The moderation service returned an invalid response."
                ) from exc

        if not verdict.safe:
            logger.info("Photo rejected by moderation: %s", verdict.reason)
        return verdict.safe


@lru_cache
def _build_moderator(config: GeminiClientConfig, model: str) -> GeminiImageModerator:
    return GeminiImageModerator(model=model, client_config=config)


def get_image_moderator() -> ImageModerator | None:
    """FastAPI dependency; None when moderation is not configured.

    Posts without photos still work then; posts with photos are refused.
    Tests override it with a fake moderator.
    """
    config = get_gemini_client_config()
    if not config.is_configured:
        return None
    return _build_moderator(config, settings.MODERATION_MODEL)
