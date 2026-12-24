// Client-side checks for a recipe cover photo; the backend repeats them.
export const RECIPE_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp'

const ACCEPTED_PHOTO_TYPES = new Set(RECIPE_PHOTO_ACCEPT.split(','))
const MAX_PHOTO_BYTES = 5 * 1024 * 1024

// Why the file cannot be used, or '' when it is fine.
export function recipePhotoProblem(file) {
  if (file.type && !ACCEPTED_PHOTO_TYPES.has(file.type)) {
    return 'Unsupported file type. Upload a JPEG, PNG or WebP photo.'
  }
  if (file.size > MAX_PHOTO_BYTES) return 'Photo exceeds the 5 MB limit.'
  return ''
}
