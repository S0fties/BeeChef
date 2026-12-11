"""Tests for strict AI recipe schemas and enums."""

import pytest
from pydantic import ValidationError

from app.schemas.recipe_ai import (
    ActionType,
    RecipeBlock,
    RecipeStep,
    RecipeTag,
    StepParameter,
    StructuredRecipe,
)


def _valid_recipe_dict():
    return {
        "title": "Seared Salmon with Herb Oil",
        "total_prep_minutes": 25,
        "tags": ["high_protein", "gluten_free", "quick"],
        "blocks": [
            {
                "block_id": "block_salmon",
                "title": "Pan-Seared Salmon",
                "is_assembly": False,
                "steps": [
                    {
                        "step_order": 1,
                        "action": "slice",
                        "target_ingredients": ["salmon fillet"],
                        "parameters": {"thickness_cm": 2.5},
                        "instruction_text": "Portion the salmon fillet into 2.5 cm steaks.",
                    },
                    {
                        "step_order": 2,
                        "action": "sear",
                        "target_ingredients": ["salmon fillet", "olive oil"],
                        "parameters": {"duration_sec": 240, "heat_level": "medium-high"},
                        "instruction_text": "Sear skin-side down for 4 minutes.",
                    },
                ],
            },
            {
                "block_id": "block_assembly",
                "title": "Plating",
                "is_assembly": True,
                "steps": [
                    {
                        "step_order": 1,
                        "action": "assemble",
                        "target_ingredients": ["herb oil"],
                        "parameters": {"target_block_ids": ["block_salmon"]},
                        "instruction_text": "Plate the seared salmon and drizzle with herb oil.",
                    }
                ],
            },
        ],
    }


def test_structured_recipe_validates_and_roundtrips():
    recipe = StructuredRecipe.model_validate(_valid_recipe_dict())

    assert recipe.title == "Seared Salmon with Herb Oil"
    assert recipe.total_prep_minutes == 25
    assert recipe.tags == [RecipeTag.HIGH_PROTEIN, RecipeTag.GLUTEN_FREE, RecipeTag.QUICK]
    assert recipe.blocks[0].steps[0].action == ActionType.SLICE
    assert recipe.blocks[0].steps[0].parameters.thickness_cm == 2.5
    assert recipe.blocks[1].is_assembly is True
    assert recipe.blocks[1].steps[0].parameters.target_block_ids == ["block_salmon"]

    dumped = recipe.model_dump(mode="json")
    assert StructuredRecipe.model_validate(dumped) == recipe


def test_invalid_action_type_is_rejected():
    payload = _valid_recipe_dict()
    payload["blocks"][0]["steps"][0]["action"] = "teleport"

    with pytest.raises(ValidationError):
        StructuredRecipe.model_validate(payload)


def test_invalid_recipe_tag_is_rejected():
    payload = _valid_recipe_dict()
    payload["tags"].append("not_a_real_tag")

    with pytest.raises(ValidationError):
        StructuredRecipe.model_validate(payload)


def test_step_parameter_optional_fields_default_to_none():
    step = RecipeStep(
        step_order=1,
        action=ActionType.MIX,
        target_ingredients=["flour", "water"],
        parameters=StepParameter(),
        instruction_text="Mix until combined.",
    )
    assert step.parameters.thickness_cm is None
    assert step.parameters.duration_sec is None
    assert step.parameters.heat_level is None
    assert step.parameters.target_block_ids is None


def test_block_requires_at_least_one_step():
    with pytest.raises(ValidationError):
        RecipeBlock(block_id="empty", title="Empty", is_assembly=False, steps=[])
