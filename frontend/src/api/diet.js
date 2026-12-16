import { API_V1_BASE, fetchWithAuth } from './inventory.js'

const BASE = `${API_V1_BASE}/diet`

// Must match DietType IntEnum in the backend model.
export const DIET_TYPES = [
  { value: 1, label: 'Vegan' },
  { value: 2, label: 'Mediterranean' },
  { value: 3, label: 'Low Fat' },
  { value: 4, label: 'High Carb' },
  { value: 5, label: 'Ketogenic' },
  { value: 6, label: 'Paleo' },
  { value: 7, label: 'Gluten Free' },
  { value: 8, label: 'Dairy Free' },
  { value: 9, label: 'Vegetarian' },
  { value: 10, label: 'High Protein' },
  { value: 11, label: 'Pescatarian' },
  { value: 12, label: 'Flexitarian' },
  { value: 13, label: 'Low Carb' },
  { value: 14, label: 'Whole30' },
  { value: 15, label: 'Whole Foods' },
  { value: 16, label: 'DASH' },
  { value: 17, label: 'Anti-Inflammatory' },
  { value: 18, label: 'FODMAP' },
]

// Resolves to DietResponse[]: [{ id, diet_type, ... }]
export const fetchDiets = () => fetchWithAuth(BASE, { method: 'GET' })

// Resolves to the created DietResponse object
export const addDiet = (dietType) =>
  fetchWithAuth(BASE, {
    method: 'POST',
    body: JSON.stringify({ diet_type: dietType }),
  })

// Resolves to null / empty (204 No Content)
export const deleteDiet = (dietId) =>
  fetchWithAuth(`${BASE}/${dietId}`, { method: 'DELETE' })