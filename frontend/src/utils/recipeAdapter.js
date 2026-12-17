import { formatTagLabel } from '../api/recipes.js'

// Turns a recipe from the BeeChef API (/api/recipes) into the shape the shared
// RecipeCard component reads (see utils/recipeCard.js -> normalizeRecipe).

function flattenBlocks(blocks) {
  const steps = []
  ;(blocks ?? []).forEach((block) => {
    ;(block.steps ?? []).forEach((step, index) => {
      const seconds = step.parameters?.duration_sec
      steps.push({
        // Show each block's title on its first step, so the parallel blocks stay visible.
        title: index === 0 ? (block.is_assembly ? `${block.title} (final)` : block.title) : null,
        instruction: step.instruction_text,
        duration_minutes: seconds ? Math.max(1, Math.round(seconds / 60)) : null,
      })
    })
  })
  return steps
}

function toCardIngredient(ingredient, pending, isPersonal) {
  const fromStock = ingredient.item_id != null
  const missing = Boolean(ingredient.missing)
  let availability = {}
  if (missing) {
    availability = { is_available: false } // shown as "Missing": needs to be bought
  } else if (pending && fromStock && !isPersonal) {
    availability = { is_available: true } // shown as "In stock" before the meal is cooked
  }
  return {
    item_id: ingredient.item_id,
    name: ingredient.name,
    quantity: ingredient.quantity ?? '',
    unit: ingredient.quantity == null ? 'to taste' : ingredient.unit ?? '',
    notes: missing
      ? 'Not in your storage: buy it first'
      : isPersonal || fromStock
        ? null
        : 'Pantry staple',
    ...availability,
  }
}

// Needed appliances. The household had all of them when the recipe was suggested,
// except the ones in missing_appliances ("Ignore missing appliances" was chosen).
function toCardAppliances(recipe, pending) {
  const missing = recipe.missing_appliances ?? []
  const missingKeys = new Set(missing.map((name) => name.toLowerCase()))
  const names = [...(recipe.required_appliances ?? [])]
  missing.forEach((name) => {
    if (!names.some((existing) => existing.toLowerCase() === name.toLowerCase())) names.push(name)
  })
  return names.map((name) => ({
    name,
    ...(pending ? { is_available: !missingKeys.has(name.toLowerCase()) } : {}),
  }))
}

export function toRecipeCardData(recipe) {
  const pending = (recipe.status ?? 'suggested') === 'suggested'
  const isPersonal = Boolean(recipe.is_personal)
  return {
    id: recipe.meal_id,
    title: recipe.title,
    ...(recipe.image_url ? { image_url: recipe.image_url } : {}),
    is_ai_generated: !isPersonal,
    ...(isPersonal ? { source_type: 'personal', source_label: 'Personal Recipe' } : {}),
    total_time_minutes: recipe.total_prep_minutes,
    ...(recipe.servings ? { servings: recipe.servings } : {}),
    tags: (recipe.tags ?? []).map(formatTagLabel),
    ingredients: (recipe.ingredients ?? []).map((ingredient) =>
      toCardIngredient(ingredient, pending, isPersonal),
    ),
    appliances: toCardAppliances(recipe, pending),
    steps: flattenBlocks(recipe.blocks),
  }
}

export function approvalStatusOf(recipe) {
  if (recipe.status === 'approved') return 'approved'
  if (recipe.status === 'rejected') return 'rejected'
  return 'idle'
}
