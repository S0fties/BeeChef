"""Unit tests for shared Gemini client configuration (API key vs. Vertex AI ADC)."""

from fastapi import HTTPException
import pytest

from app.core.config import settings
from app.services import gemini_client, image_moderator, receipt_scanner, recipe_generator


def test_config_is_configured_in_api_key_mode():
    assert gemini_client.GeminiClientConfig(use_vertexai=False, api_key="key").is_configured is True
    assert gemini_client.GeminiClientConfig(use_vertexai=False, api_key=None).is_configured is False
    assert gemini_client.GeminiClientConfig(use_vertexai=False, api_key="").is_configured is False


def test_config_is_configured_in_vertexai_mode():
    assert (
        gemini_client.GeminiClientConfig(
            use_vertexai=True, api_key=None, project="my-gcp-project", location="global"
        ).is_configured
        is True
    )
    assert (
        gemini_client.GeminiClientConfig(
            use_vertexai=True, api_key="stale-key", project=None, location="global"
        ).is_configured
        is False
    )


def test_create_gemini_client_uses_vertexai_without_api_key(monkeypatch):
    captured = {}

    def fake_client(**kwargs):
        captured.update(kwargs)
        return "vertex-client"

    monkeypatch.setattr(gemini_client.genai, "Client", fake_client)

    client = gemini_client.create_gemini_client(
        gemini_client.GeminiClientConfig(
            use_vertexai=True,
            api_key="stale-key",
            project="project-123",
            location="global",
        ),
        timeout_ms=45_000,
    )

    assert client == "vertex-client"
    assert captured["vertexai"] is True
    assert captured["project"] == "project-123"
    assert captured["location"] == "global"
    assert "api_key" not in captured
    assert captured["http_options"].timeout == 45_000


def test_create_gemini_client_uses_api_key_mode(monkeypatch):
    captured = {}

    def fake_client(**kwargs):
        captured.update(kwargs)
        return "apikey-client"

    monkeypatch.setattr(gemini_client.genai, "Client", fake_client)

    client = gemini_client.create_gemini_client(
        gemini_client.GeminiClientConfig(use_vertexai=False, api_key="secret-key"),
        timeout_ms=30_000,
    )

    assert client == "apikey-client"
    assert captured["api_key"] == "secret-key"
    assert "vertexai" not in captured
    assert captured["http_options"].timeout == 30_000


def test_dependencies_work_with_vertexai_adc_and_no_api_key(monkeypatch):
    calls = []

    def fake_client(**kwargs):
        calls.append(kwargs)
        return object()

    monkeypatch.setattr(gemini_client.genai, "Client", fake_client)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "GROQ_API_KEY", None)
    monkeypatch.setattr(settings, "RECIPE_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GOOGLE_GENAI_USE_VERTEXAI", True)
    monkeypatch.setattr(settings, "GOOGLE_CLOUD_PROJECT", "beechef-gcp-proj")
    monkeypatch.setattr(settings, "GOOGLE_CLOUD_LOCATION", "global")

    recipe_generator._build_generator.cache_clear()
    receipt_scanner._build_scanner.cache_clear()
    image_moderator._build_moderator.cache_clear()
    try:
        gen = recipe_generator.get_recipe_generator()
        scanner = receipt_scanner.get_receipt_scanner()
        moderator = image_moderator.get_image_moderator()

        assert isinstance(gen, recipe_generator.GeminiRecipeGenerator)
        assert isinstance(scanner, receipt_scanner.GeminiReceiptScanner)
        assert isinstance(moderator, image_moderator.GeminiImageModerator)
        assert len(calls) == 3
        for call in calls:
            assert call["vertexai"] is True
            assert call["project"] == "beechef-gcp-proj"
            assert call["location"] == "global"
            assert "api_key" not in call
    finally:
        recipe_generator._build_generator.cache_clear()
        receipt_scanner._build_scanner.cache_clear()
        image_moderator._build_moderator.cache_clear()


def test_dependencies_report_unconfigured_when_neither_mode_is_set(monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "GROQ_API_KEY", None)
    monkeypatch.setattr(settings, "GOOGLE_GENAI_USE_VERTEXAI", False)
    monkeypatch.setattr(settings, "GOOGLE_CLOUD_PROJECT", None)

    with pytest.raises(HTTPException) as recipe_exc:
        recipe_generator.get_recipe_generator()
    assert recipe_exc.value.status_code == 503

    with pytest.raises(HTTPException) as receipt_exc:
        receipt_scanner.get_receipt_scanner()
    assert receipt_exc.value.status_code == 503

    assert image_moderator.get_image_moderator() is None
