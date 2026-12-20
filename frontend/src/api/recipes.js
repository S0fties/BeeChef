import { fetchWithAuth, getStoredToken } from './inventory.js'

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

export async function fetchPersonalRecipes(householdId) {
  const params = new URLSearchParams()
  if (householdId != null) params.set('household_id', String(householdId))
  const query = params.toString()
  return fetchWithAuth(`${RECIPES_BASE}/personal${query ? `?${query}` : ''}`, {
    method: 'GET',
  })
}

export async function createPersonalRecipe(payload) {
  return fetchWithAuth(`${RECIPES_BASE}/personal`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

// Quick filters of the generation form (UI-05); values match the backend's
// RecipeGenerateRequest.diets / meal_types. The diets are those of the Diets page.
// The form shows the first DIET_FILTERS_SHOWN; the rest open with "Show more".
export const DIET_FILTER_OPTIONS = [
  { value: 'vegan', label: 'Vegan' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'gluten_free', label: 'Gluten-free' },
  { value: 'dairy_free', label: 'Dairy-free' },
  { value: 'ketogenic', label: 'Ketogenic' },
  { value: 'mediterranean', label: 'Mediterranean' },
  { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'flexitarian', label: 'Flexitarian' },
  { value: 'low_carb', label: 'Low carb' },
  { value: 'high_carb', label: 'High carb' },
  { value: 'low_fat', label: 'Low fat' },
  { value: 'high_protein', label: 'High protein' },
  { value: 'paleo', label: 'Paleo' },
  { value: 'whole30', label: 'Whole30' },
  { value: 'whole_foods', label: 'Whole foods' },
  { value: 'dash', label: 'DASH' },
  { value: 'anti_inflammatory', label: 'Anti-inflammatory' },
  { value: 'low_fodmap', label: 'Low FODMAP' },
]

export const DIET_FILTERS_SHOWN = 6

export const MEAL_FILTER_OPTIONS = [
  { value: 'meat', label: 'Meat dishes' },
  { value: 'stew', label: 'Stews' },
  { value: 'soup', label: 'Soup only' },
  { value: 'bread_pastry', label: 'Breads & pastries' },
  { value: 'dessert', label: 'Dessert only' },
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'light', label: 'Light meals' },
  { value: 'salad', label: 'Salads' },
  { value: 'snack', label: 'Snacks' },
  { value: 'olive_oil', label: 'Olive-oil dishes' },
  { value: 'pasta_rice', label: 'Pasta & rice' },
  { value: 'side_dish', label: 'Sides & mezes' },
]

// '' = any time; otherwise the maximum total preparation time in minutes.
export const COOKING_TIME_OPTIONS = [
  { value: '', label: 'Any time' },
  { value: '15', label: 'Up to 15 min' },
  { value: '30', label: 'Up to 30 min' },
  { value: '45', label: 'Up to 45 min' },
  { value: '60', label: 'Up to 1 hour' },
  { value: '120', label: 'Up to 2 hours' },
]

// statuses: review states to list ('suggested' = in progress, 'approved' = history).
export async function fetchRecipes({
  tags = [],
  matchAll = false,
  onlyMine = false,
  excludePersonal = false,
  statuses = [],
} = {}) {
  const params = new URLSearchParams()
  statuses.forEach((value) => params.append('status', value))
  tags.forEach((tag) => {
    if (tag) params.append('tags', tag)
  })
  if (tags.length > 0) {
    params.set('match_all', String(Boolean(matchAll)))
  }
  if (onlyMine) {
    params.set('only_mine', 'true')
  }
  if (excludePersonal) {
    params.set('exclude_personal', 'true')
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

// Approve a suggested recipe: the backend deducts its ingredients from inventory once.
// Returns { recipe, already_processed, deductions }.
export async function approveRecipe(mealId) {
  return fetchWithAuth(`${RECIPES_BASE}/${mealId}/approve`, {
    method: 'POST',
  })
}

// Reject a suggested recipe; inventory is never changed.
export async function rejectRecipe(mealId) {
  return fetchWithAuth(`${RECIPES_BASE}/${mealId}/reject`, {
    method: 'POST',
  })
}

export async function uploadRecipePhoto(mealId, file) {
  const form = new FormData()
  form.append('file', file)

  const headers = {}
  const token = getStoredToken()
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${RECIPES_BASE}/${mealId}/photo`, {
    method: 'PUT',
    headers,
    body: form,
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const detail = data?.detail
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((d) => d.msg).join(', ')
          : `Request failed with status ${response.status}`
    const error = new Error(message)
    error.status = response.status
    error.detail = detail
    throw error
  }

  return data
}

export async function deleteRecipePhoto(mealId) {
  return fetchWithAuth(`${RECIPES_BASE}/${mealId}/photo`, {
    method: 'DELETE',
  })
}
