import { fetchWithAuth } from './inventory.js'

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const RECIPES_BASE = `${API_ORIGIN}/api/recipes`

export const RECIPE_TAG_OPTIONS = [
  { value: 'vegan', label: 'Vegan' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'gluten_free', label: 'Gluten Free' },
  { value: 'dairy_free', label: 'Dairy Free' },
  { value: 'nut_free', label: 'Nut Free' },
  { value: 'keto', label: 'Keto' },
  { value: 'low_carb', label: 'Low Carb' },
  { value: 'high_protein', label: 'High Protein' },
  { value: 'quick', label: 'Quick' },
  { value: 'one_pot', label: 'One Pot' },
  { value: 'meal_prep', label: 'Meal Prep' },
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'dessert', label: 'Dessert' },
  { value: 'soup', label: 'Soup' },
  { value: 'salad', label: 'Salad' },
  { value: 'pasta', label: 'Pasta' },
  { value: 'spicy', label: 'Spicy' },
  { value: 'mediterranean', label: 'Mediterranean' },
  { value: 'turkish', label: 'Turkish' },
  { value: 'italian', label: 'Italian' },
  { value: 'asian', label: 'Asian' },
  { value: 'mexican', label: 'Mexican' },
]

export function formatTagLabel(tag) {
  return String(tag || '')
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export async function generateRecipe(payload) {
  return fetchWithAuth(`${RECIPES_BASE}/generate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function fetchRecipes({ tags = [], matchAll = false, onlyMine = false } = {}) {
  const params = new URLSearchParams()
  tags.forEach((tag) => {
    if (tag) params.append('tags', tag)
  })
  if (tags.length > 0) {
    params.set('match_all', String(Boolean(matchAll)))
  }
  if (onlyMine) {
    params.set('only_mine', 'true')
  }
  const qs = params.toString()
  return fetchWithAuth(`${RECIPES_BASE}${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  })
}

export async function fetchFavoriteRecipes() {
  return fetchWithAuth(`${RECIPES_BASE}/favorites`, {
    method: 'GET',
  })
}

export async function forkRecipe(mealId) {
  return fetchWithAuth(`${RECIPES_BASE}/${mealId}/fork`, {
    method: 'POST',
  })
}

export async function updateRecipe(mealId, payload) {
  return fetchWithAuth(`${RECIPES_BASE}/${mealId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteRecipe(mealId) {
  return fetchWithAuth(`${RECIPES_BASE}/${mealId}`, {
    method: 'DELETE',
  })
}

export async function addFavoriteMeal(mealId) {
  return fetchWithAuth(`${RECIPES_BASE}/${mealId}/favorite`, {
    method: 'POST',
  })
}

export async function removeFavoriteMeal(mealId) {
  return fetchWithAuth(`${RECIPES_BASE}/${mealId}/favorite`, {
    method: 'DELETE',
  })
}
