import { useEffect, useRef, useState } from 'react'
import { ImagePlus, LoaderCircle, X } from 'lucide-react'
import { useAuthorizedImages } from '../../hooks/useAuthorizedImages'
import { api } from '../../services/api'

const DESCRIPTION_MAX = 500
const PHOTO_MAX_COUNT = 4
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const PHOTO_MAX_BYTES = 10 * 1024 * 1024
const UPDATE_ERROR = 'Could not update the post. Please try again.'

const inputClass =
  'w-full rounded-2xl border border-[#dfe3d8] bg-[#fbfcf9] px-3 text-sm text-[#253b2d] outline-none placeholder:text-[#a0a49a] focus:border-[#6d8a64] focus:ring-2 focus:ring-[#dce7d4]'

function parseImageId(url) {
  const segment = url.split('/').pop()
  return Number(segment)
}

function EditMealPostDialog({ post, onClose, onUpdated }) {
  const [description, setDescription] = useState(post.description ?? '')
  const [removedUrls, setRemovedUrls] = useState(() => new Set())
  const [newPhotos, setNewPhotos] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const previewUrls = useRef(new Set())
  const authorizedExisting = useAuthorizedImages(post.image_urls)

  const keptExisting = post.image_urls
    .map((url, index) => ({
      url,
      imageId: parseImageId(url),
      src: authorizedExisting[index]?.src ?? null,
    }))
    .filter((item) => !removedUrls.has(item.url))

  const totalPhotoCount = keptExisting.length + newPhotos.length

  useEffect(() => {
    const urls = previewUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  useEffect(() => {
    if (saving) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [saving, onClose])

  const handlePhotoChange = (event) => {
    const files = Array.from(event.target.files ?? [])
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

    const room = PHOTO_MAX_COUNT - totalPhotoCount
    if (valid.length > room) message = `You can add up to ${PHOTO_MAX_COUNT} photos.`
    const added = valid.slice(0, Math.max(room, 0)).map((file) => {
      const url = URL.createObjectURL(file)
      previewUrls.current.add(url)
      return { file, url }
    })

    setError(message)
    if (added.length > 0) setNewPhotos((current) => [...current, ...added])
  }

  const removeExistingPhoto = (url) => {
    setRemovedUrls((current) => {
      const next = new Set(current)
      next.add(url)
      return next
    })
    setError('')
  }

  const removeNewPhoto = (index) => {
    const { url } = newPhotos[index]
    URL.revokeObjectURL(url)
    previewUrls.current.delete(url)
    setNewPhotos((current) => current.filter((_, position) => position !== index))
    setError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return

    setError('')
    setSaving(true)
    try {
      const updated = await api.updateMealPost(post.id, {
        description: description.trim(),
        removeImageIds: Array.from(removedUrls).map(parseImageId),
        images: newPhotos.map((photo) => photo.file),
      })
      onUpdated(updated)
    } catch (updateError) {
      setError(updateError?.message || UPDATE_ERROR)
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-[#17251c]/40 p-0 pb-[env(safe-area-inset-bottom)] backdrop-blur-[2px] sm:items-center sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-meal-title"
        className="max-h-[min(90dvh,760px)] w-full max-w-[480px] overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="edit-meal-title" className="m-0 text-2xl font-bold text-[#253b2d]">
              Edit post
            </h2>
            <p className="mb-0 mt-1 text-sm text-[#74796e]">{post.recipe.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#777a72] transition hover:bg-[#f3f4ee] hover:text-[#253b2d] disabled:opacity-50"
            aria-label="Close edit post dialog"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label
                htmlFor="edit-meal-description"
                className="block text-sm font-semibold text-[#354a39]"
              >
                Caption <span className="font-normal text-[#8b9086]">(optional)</span>
              </label>
              <span className="text-xs text-[#8b9086]">
                {description.length}/{DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="edit-meal-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={DESCRIPTION_MAX}
              rows={3}
              placeholder="How did it turn out?"
              disabled={saving}
              className={`${inputClass} resize-none py-3 leading-relaxed`}
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {keptExisting.map((photo, index) => (
              <div
                key={photo.url}
                className="relative aspect-square overflow-hidden rounded-xl border border-[#eef1ea] bg-[#f4f7ef]"
              >
                {photo.src ? (
                  <img
                    src={photo.src}
                    alt={`Photo ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#52704d]">
                    <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeExistingPhoto(photo.url)}
                  disabled={saving}
                  aria-label={`Remove photo ${index + 1}`}
                  className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-[#a33d2c] shadow-sm transition hover:bg-white disabled:opacity-50"
                >
                  <X aria-hidden="true" size={14} />
                </button>
              </div>
            ))}

            {newPhotos.map((photo, index) => {
              const displayIndex = keptExisting.length + index + 1
              return (
                <div
                  key={photo.url}
                  className="relative aspect-square overflow-hidden rounded-xl border border-[#eef1ea] bg-[#f4f7ef]"
                >
                  <img
                    src={photo.url}
                    alt={`Photo ${displayIndex} preview`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeNewPhoto(index)}
                    disabled={saving}
                    aria-label={`Remove photo ${displayIndex}`}
                    className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-[#a33d2c] shadow-sm transition hover:bg-white disabled:opacity-50"
                  >
                    <X aria-hidden="true" size={14} />
                  </button>
                </div>
              )
            })}

            {totalPhotoCount < PHOTO_MAX_COUNT && (
              <label
                htmlFor="edit-meal-photos"
                className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#cfd8c8] bg-[#fbfcf9] p-2 text-center text-[#5f7a61] transition hover:bg-[#f4f7ef] focus-within:ring-2 focus-within:ring-[#dce7d4] ${
                  totalPhotoCount === 0 ? 'col-span-4 py-5' : 'aspect-square'
                }`}
              >
                <ImagePlus aria-hidden="true" size={22} />
                <span id="edit-meal-photos-label" className="text-xs font-semibold">
                  Add photos
                </span>
                {totalPhotoCount === 0 && (
                  <span id="edit-meal-photos-hint" className="text-xs text-[#8b9086]">
                    Optional · up to {PHOTO_MAX_COUNT} · JPEG, PNG or WebP, 10 MB each
                  </span>
                )}
                <input
                  id="edit-meal-photos"
                  type="file"
                  multiple
                  accept={PHOTO_TYPES.join(',')}
                  aria-labelledby="edit-meal-photos-label"
                  aria-describedby={totalPhotoCount === 0 ? 'edit-meal-photos-hint' : undefined}
                  onChange={handlePhotoChange}
                  disabled={saving}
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
              disabled={saving}
              className="h-11 rounded-2xl px-4 text-sm font-semibold text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#36583b] px-5 text-sm font-semibold text-white transition hover:bg-[#29472f] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving && (
                <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
              )}
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default EditMealPostDialog
