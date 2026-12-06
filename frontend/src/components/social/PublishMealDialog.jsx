import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ImagePlus, LoaderCircle, Trash2, X } from 'lucide-react'
import { useHouseholds } from '../../hooks/useHouseholds'
import { api } from '../../services/api'

// Same limits as the backend, so most mistakes are caught before uploading.
const TITLE_MAX = 100
const DESCRIPTION_MAX = 500
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const PHOTO_MAX_BYTES = 10 * 1024 * 1024
const PUBLISH_ERROR = 'Could not publish the meal. Please try again.'

const inputClass =
  'w-full rounded-2xl border border-[#dfe3d8] bg-[#fbfcf9] px-3 text-sm text-[#253b2d] outline-none placeholder:text-[#a0a49a] focus:border-[#6d8a64] focus:ring-2 focus:ring-[#dce7d4]'

function PublishMealDialog({ onClose, onPublished }) {
  const { activeHousehold, loading: householdsLoading, error: householdsError } =
    useHouseholds()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [publishing, setPublishing] = useState(false)
  const previewUrl = useRef(null)

  const canPublish = Boolean(activeHousehold) && !householdsLoading && !publishing

  useEffect(
    () => () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    },
    [],
  )

  useEffect(() => {
    if (publishing) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [publishing, onClose])

  const replacePhoto = (file) => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = file ? URL.createObjectURL(file) : null
    setPhoto(file ? { file, url: previewUrl.current } : null)
  }

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0]
    // Clear the input so picking the same file again still fires a change.
    event.target.value = ''
    if (!file) return

    if (!PHOTO_TYPES.includes(file.type)) {
      setError('Choose a JPEG, PNG or WebP photo.')
      return
    }
    if (file.size > PHOTO_MAX_BYTES) {
      setError('Photo must be 10 MB or smaller.')
      return
    }
    setError('')
    replacePhoto(file)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canPublish) return

    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Give your meal a title.')
      return
    }

    setError('')
    setPublishing(true)
    try {
      const post = await api.publishMealPost({
        householdId: activeHousehold.id,
        title: trimmedTitle,
        description: description.trim(),
        image: photo?.file ?? null,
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
              {householdsLoading && 'Loading your household...'}
              {!householdsLoading && activeHousehold && (
                <>
                  Sharing from{' '}
                  <strong className="font-semibold text-[#36583b]">
                    {activeHousehold.name}
                  </strong>
                </>
              )}
              {!householdsLoading && !activeHousehold && !householdsError &&
                'Join or create a household to share meals.'}
            </p>
            {!householdsLoading && !activeHousehold && !householdsError && (
              <Link
                to="/household"
                className="mt-1 inline-block text-sm font-semibold text-[#36583b] underline-offset-2 hover:underline"
              >
                Go to My Houses
              </Link>
            )}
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

        {householdsError && (
          <p
            role="alert"
            className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
          >
            {householdsError}
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="meal-title"
              className="mb-2 block text-sm font-semibold text-[#354a39]"
            >
              Meal name
            </label>
            <input
              id="meal-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={TITLE_MAX}
              placeholder="e.g. Tomato pasta"
              autoComplete="off"
              autoFocus
              disabled={publishing}
              className={`${inputClass} h-12`}
            />
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label
                htmlFor="meal-description"
                className="block text-sm font-semibold text-[#354a39]"
              >
                Description <span className="font-normal text-[#8b9086]">(optional)</span>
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

          <div>
            {photo ? (
              <div className="relative overflow-hidden rounded-2xl border border-[#eef1ea] bg-[#f4f7ef]">
                <img
                  src={photo.url}
                  alt="Selected photo preview"
                  className="aspect-[4/3] w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => replacePhoto(null)}
                  disabled={publishing}
                  className="absolute right-2 top-2 flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#a33d2c] shadow-sm transition hover:bg-white disabled:opacity-50"
                >
                  <Trash2 aria-hidden="true" size={14} />
                  Remove photo
                </button>
              </div>
            ) : (
              <label
                htmlFor="meal-photo"
                className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-[#cfd8c8] bg-[#fbfcf9] px-4 py-6 text-center text-[#5f7a61] transition hover:bg-[#f4f7ef] focus-within:ring-2 focus-within:ring-[#dce7d4]"
              >
                <ImagePlus aria-hidden="true" size={24} />
                <span id="meal-photo-label" className="text-sm font-semibold">
                  Add a photo
                </span>
                <span id="meal-photo-hint" className="text-xs text-[#8b9086]">
                  JPEG, PNG or WebP, up to 10 MB
                </span>
                <input
                  id="meal-photo"
                  type="file"
                  aria-labelledby="meal-photo-label"
                  aria-describedby="meal-photo-hint"
                  accept={PHOTO_TYPES.join(',')}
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
