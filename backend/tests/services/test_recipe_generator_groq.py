"""Groq recipe generator: strict schema, word normalization and retries (no network)."""

import json

import httpx

from app.schemas.recipe_ai import RecipeGenerationResult
from app.services import recipe_generator as rg
from tests.api.test_recipes_api import _make_structured_recipe


def _walk(node, path="$"):
    if isinstance(node, dict):
        yield path, node
        for key, value in node.items():
            yield from _walk(value, f"{path}.{key}")
    elif isinstance(node, list):
        for index, value in enumerate(node):
            yield from _walk(value, f"{path}[{index}]")


def test_strict_schema_meets_groq_rules_and_keeps_field_names():
    schema = rg.strict_json_schema(RecipeGenerationResult, relax_enums=True)

    for path, node in _walk(schema):
        assert "$ref" not in node and "anyOf" not in node and "enum" not in node, path
        if node.get("type") == "object":
            assert node["required"] == list(node["properties"]), path
            assert node["additionalProperties"] is False, path

    recipe = schema["properties"]["suggestions"]["items"]
    assert "title" in recipe["required"]  # a field called "title" is not the JSON keyword
    assert "title" in recipe["properties"]["blocks"]["items"]["required"]
    action = recipe["properties"]["blocks"]["items"]["properties"]["steps"]["items"][
        "properties"
    ]["action"]
    assert "One of: chop" in action["description"]


def test_normalize_maps_near_miss_words():
    data = RecipeGenerationResult(suggestions=[_make_structured_recipe()]).model_dump(mode="json")
    recipe = data["suggestions"][0]
    recipe["tags"] = ["Vegan", "gluten-free", "made_up_tag"]
    recipe["ingredients"] = [
        {"item_id": None, "name": "Garlic", "quantity": 2, "unit": "cloves", "missing": False},
        {"item_id": None, "name": "Salt", "quantity": 1, "unit": "pinch", "missing": False},
    ]
    recipe["blocks"][0]["steps"][0]["action"] = "Sauté"
    recipe["blocks"][0]["steps"][1]["action"] = "simmer gently"
    recipe["blocks"][1]["steps"][0]["action"] = "wobble"

    result = RecipeGenerationResult.model_validate(rg.normalize_recipe_output(data))
    parsed = result.suggestions[0]
    assert [tag.value for tag in parsed.tags] == ["vegan", "gluten_free"]
    assert [i.unit for i in parsed.ingredients] == ["piece", None]
    actions = [step.action.value for block in parsed.blocks for step in block.steps]
    assert actions == ["saute", "simmer", "assemble"]


def _generator(responses):
    generator = rg.GroqRecipeGenerator("test-key", ("big", "small"), 4500)
    calls = []

    def handler(request):
        calls.append(json.loads(request.content)["model"])
        return responses.pop(0)

    generator._client = httpx.Client(transport=httpx.MockTransport(handler))
    return generator, calls


def _ok():
    content = RecipeGenerationResult(suggestions=[_make_structured_recipe()]).model_dump_json()
    return httpx.Response(
        200, json={"choices": [{"finish_reason": "stop", "message": {"content": content}}]}
    )


def test_groq_retries_when_the_model_breaks_the_schema(monkeypatch):
    monkeypatch.setattr(rg.time, "sleep", lambda seconds: None)
    broken = httpx.Response(
        400,
        json={"error": {"code": "json_validate_failed", "message": "Generated JSON does not match"}},
    )
    generator, calls = _generator([broken, _ok()])

    assert len(generator.generate(None, {})) == 1
    assert calls == ["big", "big"]


def test_groq_uses_the_second_model_when_the_first_is_rate_limited(monkeypatch):
    monkeypatch.setattr(rg.time, "sleep", lambda seconds: None)
    limited = httpx.Response(429, json={"error": {"code": "rate_limit_exceeded", "message": "slow down"}})
    generator, calls = _generator([limited, _ok()])

    assert len(generator.generate(None, {})) == 1
    assert calls == ["big", "small"]
