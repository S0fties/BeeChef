"""Unit tests for the Gemini photo moderator. Gemini itself is replaced by a fake client."""

from types import SimpleNamespace

import pytest
from google.genai import errors, types

from app.services.image_moderator import GeminiImageModerator, ImageModerationError

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16


def gemini_response(text=None, block_reason=None, finish_reason=types.FinishReason.STOP):
    return SimpleNamespace(
        text=text,
        parsed=None,
        prompt_feedback=SimpleNamespace(block_reason=block_reason) if block_reason else None,
        candidates=[SimpleNamespace(finish_reason=finish_reason)],
    )


class FakeClient:
    """Mimics genai.Client.models.generate_content and records what it was sent."""

    def __init__(self, response=None, error=None):
        self.response = response
        self.error = error
        self.calls = []
        self.models = self

    def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        return self.response


def moderator_with(client):
    return GeminiImageModerator(api_key="test-key", model="test-model", client=client)


def test_safe_verdict_allows_the_photo():
    client = FakeClient(gemini_response('{"safe": true, "reason": null}'))

    assert moderator_with(client).is_safe(PNG, "image/png") is True


def test_unsafe_verdict_rejects_the_photo():
    client = FakeClient(gemini_response('{"safe": false, "reason": "graphic violence"}'))

    assert moderator_with(client).is_safe(PNG, "image/png") is False


def test_photo_blocked_by_the_safety_filter_is_rejected():
    client = FakeClient(gemini_response(block_reason=types.BlockedReason.SAFETY))

    assert moderator_with(client).is_safe(PNG, "image/png") is False


@pytest.mark.parametrize(
    "finish_reason",
    [types.FinishReason.SAFETY, types.FinishReason.IMAGE_SAFETY, types.FinishReason.PROHIBITED_CONTENT],
)
def test_answer_stopped_for_safety_rejects_the_photo(finish_reason):
    client = FakeClient(gemini_response(finish_reason=finish_reason))

    assert moderator_with(client).is_safe(PNG, "image/png") is False


def test_sends_the_photo_with_the_strictest_safety_settings():
    client = FakeClient(gemini_response('{"safe": true}'))

    moderator_with(client).is_safe(PNG, "image/png")

    [call] = client.calls
    assert call["model"] == "test-model"
    image_parts = [part for part in call["contents"] if isinstance(part, types.Part)]
    assert image_parts[0].inline_data.data == PNG
    assert image_parts[0].inline_data.mime_type == "image/png"
    thresholds = {s.category: s.threshold for s in call["config"].safety_settings}
    assert thresholds[types.HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT] == (
        types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE
    )
    assert thresholds[types.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT] == (
        types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE
    )


@pytest.mark.parametrize("text", ["", "not json", '{"verdict": "fine"}'])
def test_unreadable_answer_is_an_error_not_an_approval(text):
    client = FakeClient(gemini_response(text))

    with pytest.raises(ImageModerationError):
        moderator_with(client).is_safe(PNG, "image/png")


@pytest.mark.parametrize(
    "error",
    [errors.APIError(503, {"error": {"message": "overloaded"}}), TimeoutError("timed out")],
    ids=["api-error", "network-error"],
)
def test_service_failure_is_an_error_not_an_approval(error):
    client = FakeClient(error=error)

    with pytest.raises(ImageModerationError):
        moderator_with(client).is_safe(PNG, "image/png")
