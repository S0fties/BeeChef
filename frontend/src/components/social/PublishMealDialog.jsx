import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ImagePlus, LoaderCircle, X } from 'lucide-react'
import { fetchFavoriteRecipes, fetchRecipes } from '../../api/recipes.js'
import { useAuthorizedImages } from '../../hooks/useAuthorizedImages'
import { api } from '../../services/api'

// Same limits as the backend, so most mistakes are caught before uploading.
const DESCRIPTION_MAX = 500
const PHOTO_MAX_COUNT = 4
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const PHOTO_MAX_BYTES = 10 * 1024 * 1024
const PUBLISH_ERROR = 'Could not publish the meal. Please try again.'
const RECIPES_ERROR = 'Could not load your recipes.'

const STATUS_BADGES = { approved: 'Cooked', suggested: 'Suggestion' }

const inputClass =
  'w-full rounded-2xl border border-[#dfe3d8] bg-[#fbfcf9] px-3 text-sm text-[#253b2d] outline-none placeholder:text-[#a0a49a] focus:border-[#6d8a64] focus:ring-2 focus:ring-[#dce7d4]'

// Recipes the user can share: their own (rejected ones left out), then
// favorites they don't own. Each recipe appears once.
function shareableRecipes(own, favorites) {
  const choices = own
    .filter((recipe) => recipe.status !== 'rejected')
    .map((recipe) => ({ ...recipe, badge: STATUS_BADGES[recipe.status] ?? null }))
  const seen = new Set(choices.map((recipe) => recipe.meal_id))
  favorites.forEach((recipe) => {
    if (!seen.has(recipe.meal_id) && recipe.status !== 'rejected') {
      seen.add(recipe.meal_id)
      choices.push({ ...recipe, badge: 'Favorite' })
    }
  })
  return choices
}

// Tells the user what the recipe card will show: the recipe's own photo, or
// none. That photo is not uploaded with the post; the post links to it.
function RecipePhotoNote({ recipe }) {
  const [photo] = useAuthorizedImages(recipe.image_url ? [recipe.image_url] : [])

  if (!recipe.image_url) {
    return (
      <p className="m-0 mt-2 text-xs text-[#74796e]">
        This recipe has no photo. You can add your own photos below.
      </p>
    )
  }

  return (
    <div className="mt-2 flex items-center gap-3 rounded-2xl bg-[#f4f8f1] p-2">
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#edf2e8]">
        {photo?.src && (
          <img src={photo.src} alt={`Photo of ${recipe.title}`} className="h-full w-full object-cover" />
        )}
      </div>
      <p className="m-0 text-xs text-[#536453]">This photo appears on the recipe card.</p>
    </div>
  )
}

function PublishMealDialog({ onClose, onPublished }) {
  const [recipes, setRecipes] = useState([])
  const [recipesLoading, setRecipesLoading] = useState(true)
  const [recipesError, setRecipesError] = useState('')
  const [recipeId, setRecipeId] = useState(null)
  const [description, setDescription] = useState('')
  const [photos, setPhotos] = useState([])
  const [error, setError] = useState('')
  const [publishing, setPublishing] = useState(false)
  const previewUrls = useRef(new Set())

  const selectedRecipe = recipes.find((recipe) => recipe.meal_id === recipeId) ?? null
  const canPublish =
    recipes.length > 0 && !recipesLoading && !recipesError && !publishing

  useEffect(() => {
    let active = true
    Promise.all([fetchRecipes({ onlyMine: true }), fetchFavoriteRecipes()])
      .then(([own, favorites]) => {
        if (active) setRecipes(shareableRecipes(own ?? [], favorites ?? []))
      })
      .catch((loadError) => {
        if (active) setRecipesError(loadError?.message || RECIPES_ERROR)
      })
      .finally(() => {
        if (active) setRecipesLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const urls = previewUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  useEffect(() => {
    if (publishing) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [publishing, onClose])

  const handlePhotoChange = (event) => {
    const files = Array.from(event.target.files ?? [])
    // Clear the input so picking the same file again still fires a change.
    event.target.value = ''
    if (files.length === 0) return

    let message = ''
    const valid = files.filter((file) => {
      if (!PHOTO_TYPES.includes(file.type)) {
        message = 'Choose JPEG, PNG or WebP photos.'
        return false
      }
      if (file.size > PHOTO_MAX_BYTES) {
        message = 'Each photo must be 10 MB or smaller.'
        return false
      }
      return true
    })

    const room = PHOTO_MAX_COUNT - photos.length
    if (valid.length > room) message = `You can add up to ${PHOTO_MAX_COUNT} photos.`
    const added = valid.slice(0, room).map((file) => {
      const url = URL.createObjectURL(file)
      previewUrls.current.add(url)
      return { file, url }
    })

    setError(message)
    if (added.length > 0) setPhotos([...photos, ...added])
  }

  const removePhoto = (index) => {
    const { url } = photos[index]
    URL.revokeObjectURL(url)
    previewUrls.current.delete(url)
    setPhotos(photos.filter((_, position) => position !== index))
    setError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canPublish) return
    if (!recipeId) {
      setError('Choose a recipe to share.')
      return
    }

    setError('')
    setPublishing(true)
    try {
      const post = await api.publishMealPost({
        recipeId,
        description: description.trim(),
        images: photos.map((photo) => photo.file),
      })
      onPublished(post)
    } catch (publishError) {
      setError(publishError?.message || PUBLISH_ERROR)
      setPublishing(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-[#17251c]/40 p-0 pb-[env(safe-area-inset-bottom)] backdrop-blur-[2px] sm:items-center sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget && !publishing) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-meal-title"
        className="max-h-[min(90dvh,760px)] w-full max-w-[480px] overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="publish-meal-title" className="m-0 text-2xl font-bold text-[#253b2d]">
              Share a meal
            </h2>
            <p className="mb-0 mt-2 text-sm leading-6 text-[#74796e]">
              Pick the recipe you cooked or want to cook, and add photos if you like.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={publishing}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#777a72] transition hover:bg-[#f3f4ee] hover:text-[#253b2d] disabled:opacity-50"
            aria-label="Close share meal dialog"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div>
            <p className="mb-2 mt-0 text-sm font-semibold text-[#354a39]">Recipe</p>
            {recipesLoading && (
              <div className="flex justify-center py-6 text-[#52704d]">
                <LoaderCircle aria-label="Loading recipes" size={20} className="animate-spin" />
              </div>
            )}
            {recipesError && (
              <p
                role="alert"
                className="m-0 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
              >
                {recipesError}
              </p>
            )}
            {!recipesLoading && !recipesError && recipes.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#cfd8c8] bg-[#fbfcf9] px-4 py-5 text-center">
                <p className="m-0 text-sm font-semibold text-[#2e4433]">
                  You need a recipe card to share a meal.
                </p>
                <p className="m-0 mt-1 text-sm text-[#777a72]">
                  Generate or save a recipe first, then share it here.
                </p>
                <Link
                  to="/recipes"
                  className="mt-2 inline-block text-sm font-semibold text-[#36583b] underline-offset-2 hover:underline"
                >
                  Go to Recipe Generator
                </Link>
              </div>
            )}
            {recipes.length > 0 && (
              <div
                role="radiogroup"
                aria-label="Recipe to share"
                className="max-h-56 space-y-1.5 overflow-y-auto pr-1"
              >
                {recipes.map((recipe) => (
                  <label
                    key={recipe.meal_id}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 text-sm transition ${
                      recipeId === recipe.meal_id
                        ? 'border-[#6d8a64] bg-[#f4f8f1]'
                        : 'border-[#e4e8de] bg-white hover:bg-[#fbfaf6]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="recipe"
                      value={recipe.meal_id}
                      checked={recipeId === recipe.meal_id}
                      onChange={() => {
                        setRecipeId(recipe.meal_id)
                        setError('')
                      }}
                      disabled={publishing}
                      className="accent-[#36583b]"
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold text-[#253b2d]">
                      {recipe.title}
                    </span>
                    {recipe.badge && (
                      <span
                        aria-hidden="true"
                        className="shrink-0 rounded-full border border-[#e2e8dc] bg-[#f7f9f4] px-2 py-0.5 text-[11px] font-semibold text-[#5d6659]"
                      >
                        {recipe.badge}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            )}
            {selectedRecipe && <RecipePhotoNote recipe={selectedRecipe} />}
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label
                htmlFor="meal-description"
                className="block text-sm font-semibold text-[#354a39]"
              >
                Caption <span className="font-normal text-[#8b9086]">(optional)</span>
              </label>
              <span className="text-xs text-[#8b9086]">
                {description.length}/{DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="meal-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={DESCRIPTION_MAX}
              rows={3}
              placeholder="How did it turn out?"
              disabled={publishing}
              className={`${inputClass} resize-none py-3 leading-relaxed`}
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {photos.map((photo, index) => (
              <div
                key={photo.url}
                className="relative aspect-square overflow-hidden rounded-xl border border-[#eef1ea] bg-[#f4f7ef]"
              >
                <img
                  src={photo.url}
                  alt={`Photo ${index + 1} preview`}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(index)}
                  disabled={publishing}
                  aria-label={`Remove photo ${index + 1}`}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-[#a33d2c] shadow-sm transition hover:bg-white disabled:opacity-50"
                >
                  <X aria-hidden="true" size={14} />
                </button>
              </div>
            ))}
            {photos.length < PHOTO_MAX_COUNT && (
              <label
                htmlFor="meal-photos"
                className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#cfd8c8] bg-[#fbfcf9] p-2 text-center text-[#5f7a61] transition hover:bg-[#f4f7ef] focus-within:ring-2 focus-within:ring-[#dce7d4] ${
                  photos.length === 0 ? 'col-span-4 py-5' : 'aspect-square'
                }`}
              >
                <ImagePlus aria-hidden="true" size={22} />
                <span id="meal-photos-label" className="text-xs font-semibold">
                  Add photos
                </span>
                {photos.length === 0 && (
                  <span id="meal-photos-hint" className="text-xs text-[#8b9086]">
                    Optional · up to {PHOTO_MAX_COUNT} · JPEG, PNG or WebP, 10 MB each
                  </span>
                )}
                <input
                  id="meal-photos"
                  type="file"
                  multiple
                  accept={PHOTO_TYPES.join(',')}
                  aria-labelledby="meal-photos-label"
                  aria-describedby={photos.length === 0 ? 'meal-photos-hint' : undefined}
                  onChange={handlePhotoChange}
                  disabled={publishing}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="m-0 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
            >
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={publishing}
              className="h-11 rounded-2xl px-4 text-sm font-semibold text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canPublish}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#36583b] px-5 text-sm font-semibold text-white transition hover:bg-[#29472f] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {publishing && (
                <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
              )}
              {publishing ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default PublishMealDialog
