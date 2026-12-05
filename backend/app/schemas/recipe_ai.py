"""Strict Pydantic schemas and Enums for structured LLM recipe generation."""

from enum import Enum

from pydantic import BaseModel, Field


class ActionType(str, Enum):
    """Expressive culinary actions used in modular recipe steps."""

    # Prep & knife work
    CHOP = "chop"
    SLICE = "slice"
    DICE = "dice"
    MINCE = "mince"
    JULIENNE = "julienne"
    PEEL = "peel"
    GRATE = "grate"
    CRUSH = "crush"
    TRIM = "trim"
    ZEST = "zest"

    # Mixing & combining
    MIX = "mix"
    WHISK = "whisk"
    FOLD = "fold"
    KNEAD = "knead"
    TOSS = "toss"
    STIR = "stir"
    EMULSIFY = "emulsify"

    # Heat & cooking
    SEAR = "sear"
    SAUTE = "saute"
    STIR_FRY = "stir_fry"
    PAN_FRY = "pan_fry"
    DEEP_FRY = "deep_fry"
    BOIL = "boil"
    SIMMER = "simmer"
    POACH = "poach"
    STEAM = "steam"
    BLANCH = "blanch"
    BAKE = "bake"
    ROAST = "roast"
    GRILL = "grill"
    BROIL = "broil"
    BRAISE = "braise"
    CARAMELIZE = "caramelize"
    REDUCE = "reduce"
    TOAST = "toast"
    MELT = "melt"

    # Processing & finishing
    BLEND = "blend"
    PUREE = "puree"
    MARINATE = "marinate"
    BRINE = "brine"
    CHILL = "chill"
    FREEZE = "freeze"
    REST = "rest"
    DRAIN = "drain"
    STRAIN = "strain"
    SEASON = "season"
    GLAZE = "glaze"
    GARNISH = "garnish"
    ASSEMBLE = "assemble"
    PLATE = "plate"
    SERVE = "serve"


class RecipeTag(str, Enum):
    """Predefined search tags for filtering and categorizing recipes."""

    # Dietary
    VEGAN = "vegan"
    VEGETARIAN = "vegetarian"
    PESCATARIAN = "pescatarian"
    GLUTEN_FREE = "gluten_free"
    DAIRY_FREE = "dairy_free"
    NUT_FREE = "nut_free"
    EGG_FREE = "egg_free"
    KETO = "keto"
    LOW_CARB = "low_carb"
    HIGH_PROTEIN = "high_protein"
    HALAL = "halal"

    # Meal & course
    BREAKFAST = "breakfast"
    BRUNCH = "brunch"
    LUNCH = "lunch"
    DINNER = "dinner"
    DESSERT = "dessert"
    SNACK = "snack"
    APPETIZER = "appetizer"
    SIDE_DISH = "side_dish"
    SOUP = "soup"
    SALAD = "salad"
    SANDWICH = "sandwich"
    PASTA = "pasta"

    # Style, effort & equipment
    QUICK = "quick"
    ONE_POT = "one_pot"
    SHEET_PAN = "sheet_pan"
    NO_COOK = "no_cook"
    MEAL_PREP = "meal_prep"
    AIR_FRYER = "air_fryer"
    GRILL = "grill"
    BAKING = "baking"
    BUDGET_FRIENDLY = "budget_friendly"
    KID_FRIENDLY = "kid_friendly"
    COMFORT_FOOD = "comfort_food"
    SPICY = "spicy"

    # Cuisine
    MEDITERRANEAN = "mediterranean"
    TURKISH = "turkish"
    ITALIAN = "italian"
    ASIAN = "asian"
    MEXICAN = "mexican"
    MIDDLE_EASTERN = "middle_eastern"
    AMERICAN = "american"
    FRENCH = "french"


class StepParameter(BaseModel):
    """Optional typed execution parameters for a single recipe step."""

    thickness_cm: float | None = Field(default=None, gt=0)
    duration_sec: int | None = Field(default=None, ge=0)
    heat_level: str | None = None
    target_block_ids: list[str] | None = None


class RecipeStep(BaseModel):
    """One atomic action inside a modular recipe block."""

    step_order: int = Field(ge=1)
    action: ActionType
    target_ingredients: list[str] = Field(default_factory=list)
    parameters: StepParameter = Field(default_factory=StepParameter)
    instruction_text: str = Field(min_length=1)


class RecipeBlock(BaseModel):
    """A self-contained preparation or assembly module within a recipe."""

    block_id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    is_assembly: bool = False
    steps: list[RecipeStep] = Field(min_length=1)


class StructuredRecipe(BaseModel):
    """Top-level structured output contract enforced on LLM recipe generation."""

    title: str = Field(min_length=1, max_length=200)
    total_prep_minutes: int = Field(ge=1)
    tags: list[RecipeTag] = Field(default_factory=list)
    blocks: list[RecipeBlock] = Field(min_length=1)
