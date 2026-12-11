import { toRecipeCardData } from './recipeAdapter.js'

// RecipeCard data for a recipe shared in a feed post.
//
// The shared RecipeCard marks ingredients and appliances as "In stock",
// "Missing" or "Pantry staple" from the owner's kitchen. In the feed those
// notes would describe someone else's kitchen, so they are dropped here.
// Recipes don't carry a photo, so the post's first photo can be passed as
// the card cover.
export function toSharedRecipeCardData(recipe, coverUrl = null) {
  const card = toRecipeCardData(recipe)
  return {
    ...card,
    ingredients: card.ingredients.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
    appliances: card.appliances.map(({ name }) => ({ name })),
    ...(coverUrl ? { image_url: coverUrl } : {}),
  }
}
