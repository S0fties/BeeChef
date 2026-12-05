"""AI recipe generation service (Structured Outputs skeleton).

TODO: Implement the actual LLM call in ``GeminiRecipeGenerator.generate`` using
Google Gemini Structured Outputs so responses are validated against
``app.schemas.recipe_ai.StructuredRecipe``.
"""

from typing import Any, Protocol

from app.schemas.recipe_ai import StructuredRecipe


class RecipeGenerationError(Exception):
    """Raised when the AI provider fails or returns invalid structured output."""


class RecipeGenerator(Protocol):
    """Interface for structured AI recipe generation backends."""

    def generate(
        self,
        prompt: str,
        preferences: dict[str, Any] | None = None,
    ) -> StructuredRecipe:
        """Generate a validated ``StructuredRecipe`` from a user prompt."""
        ...


class GeminiRecipeGenerator:
    """Placeholder Gemini generator with implementation instructions.

    What needs to be done to complete this service:
    1. Inject ``api_key: str`` and ``model: str`` in ``__init__`` and construct
       ``genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=90_000))``.
    2. Build a system instruction that explains modular ``RecipeBlock`` creation:
       - Break preparation into independent parallelizable blocks (e.g. sauce,
         protein, garnish) with unique ``block_id`` values.
       - Mark final combining blocks with ``is_assembly=True`` and populate
         ``parameters.target_block_ids`` with the prerequisite ``block_id``s.
       - Use ONLY ``ActionType`` enum values for ``step.action`` and
         ``RecipeTag`` enum values for ``recipe.tags``.
    3. Format the user's ``prompt`` together with any ``preferences`` (e.g.
       preferred/restricted items, allergies, household inventory, target tags).
    4. Call ``self._client.models.generate_content(...)`` with:
       ``config=types.GenerateContentConfig(``
       ``    system_instruction=...,``
       ``    response_mime_type="application/json",``
       ``    response_schema=StructuredRecipe,``
       ``    temperature=0.4,``
       ``)``
    5. Extract ``response.parsed`` (falling back to
       ``StructuredRecipe.model_validate_json(response.text or "")``) so
       ``ActionType`` and ``RecipeTag`` enums and nested ``RecipeBlock`` models
       are strictly enforced by Pydantic.
    6. Validate cross-block invariants (unique ``block_id``s, sequential
       ``step_order``, and ``target_block_ids`` referencing valid earlier blocks).
    7. Catch ``google.genai.errors.APIError`` / ``ValidationError`` / network
       exceptions and raise ``RecipeGenerationError``.
    """

    def generate(
        self,
        prompt: str,
        preferences: dict[str, Any] | None = None,
    ) -> StructuredRecipe:
        # TODO: Implement Gemini Structured Outputs call described in class docstring.
        raise NotImplementedError(
            "AI recipe generator is not implemented yet. "
            "Implement GeminiRecipeGenerator.generate using StructuredRecipe response_schema."
        )


def get_recipe_generator() -> RecipeGenerator:
    """FastAPI dependency returning the recipe generator (overridable in tests).

    TODO: Once ``GeminiRecipeGenerator`` is implemented:
    1. Check ``settings.GEMINI_API_KEY`` and raise HTTP 503 if unset.
    2. Return a cached ``GeminiRecipeGenerator(api_key=settings.GEMINI_API_KEY, model=...)``.
    """
    return GeminiRecipeGenerator()
