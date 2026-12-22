import { useEffect, useId, useRef, useState } from 'react'
import {
  Camera,
  ChefHat,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  ImagePlus,
  LoaderCircle,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useAuthorizedImages } from '../../hooks/useAuthorizedImages.js'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock.js'
import {
  DIFFICULTY_TONES,
  SOURCE_TONES,
  normalizeRecipe,
} from '../../utils/recipeCard.js'
import RecipeActionBar from './RecipeActionBar.jsx'
import RecipeDetailsContent from './RecipeDetailsContent.jsx'

const ACCEPTED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_PHOTO_BYTES = 5 * 1024 * 1024

function RecipeCard({
  recipe,
  expandMode = 'inline',
  defaultExpanded = false,
  expanded,
  onExpandedChange,
  detailsLoading = false,
  detailsError = '',
  onLoadDetails,
  onRetryDetails,
  isFavorite = false,
  favoritePending = false,
  onToggleFavorite,
  approvalStatus = 'idle',
  approving = false,
  rejecting = false,
  onApprove,
  onReject,
  isPublished = false,
  publishing = false,
  onPublish,
  onShare,
  onEdit,
  deleting = false,
  onDelete,
  onUploadPhoto,
  onDeletePhoto,
  photoUploading = false,
  photoError = '',
  // Leaves out the "No photo" box; used where many cards are listed, like the feed.
  hideEmptyCover = false,
  actions = [],
  className = '',
}) {
  const isControlled = expanded !== undefined
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(
    Boolean(defaultExpanded),
  )
  const isExpanded = isControlled ? Boolean(expanded) : uncontrolledExpanded

  const [failedCoverUrl, setFailedCoverUrl] = useState(null)
  const [localPhotoError, setLocalPhotoError] = useState('')
  const [asyncLoading, setAsyncLoading] = useState(false)
  const [asyncError, setAsyncError] = useState('')
  const [loadedRecipePatch, setLoadedRecipePatch] = useState(null)

  const triggerRef = useRef(null)
  const closeRef = useRef(null)
  const fileInputRef = useRef(null)
  const detailsRegionId = useId()
  const modalTitleId = useId()

  const mergedRecipe = loadedRecipePatch
    ? { ...(recipe || {}), ...loadedRecipePatch }
    : recipe
  const normalized = normalizeRecipe(mergedRecipe)
  const needsAuthorizedFetch =
    typeof normalized.coverUrl === 'string' &&
    normalized.coverUrl.startsWith('/api/')
  const authorizedImages = useAuthorizedImages(
    needsAuthorizedFetch ? [normalized.coverUrl] : [],
  )
  const authorizedEntry = needsAuthorizedFetch ? authorizedImages[0] : null
  const resolvedCoverSrc = needsAuthorizedFetch
    ? authorizedEntry?.src || null
    : normalized.coverUrl
  const showCoverImage =
    Boolean(resolvedCoverSrc) && failedCoverUrl !== normalized.coverUrl
  const canImportPhoto = Boolean(onUploadPhoto)
  const effectivePhotoError = photoError || localPhotoError
  const showCover =
    showCoverImage || canImportPhoto || photoUploading || !hideEmptyCover

  const handleOpenFilePicker = () => {
    if (!canImportPhoto || photoUploading) return
    setLocalPhotoError('')
    fileInputRef.current?.click()
  }

  const handleFileChange = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !onUploadPhoto) return

    if (file.type && !ACCEPTED_PHOTO_TYPES.has(file.type)) {
      setLocalPhotoError('Unsupported file type. Upload a JPEG, PNG or WebP photo.')
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setLocalPhotoError('Photo exceeds the 5 MB limit.')
      return
    }

    setLocalPhotoError('')
    setFailedCoverUrl(null)
    onUploadPhoto(file, recipe)
  }

  const isModalMode = expandMode === 'modal'
  const effectivePublish = onPublish || onShare
  const effectiveLoading = Boolean(detailsLoading || asyncLoading)
  const effectiveError = detailsError || asyncError

  const runLoadDetails = async () => {
    if (!onLoadDetails) return
    setAsyncLoading(true)
    setAsyncError('')
    try {
      const result = await onLoadDetails(recipe)
      if (result && typeof result === 'object') {
        setLoadedRecipePatch(result)
      }
    } catch (err) {
      setAsyncError(err?.message || 'Could not load recipe details.')
    } finally {
      setAsyncLoading(false)
    }
  }

  const handleSetExpanded = (nextExpanded, { restoreFocus = false } = {}) => {
    if (!isControlled) {
      setUncontrolledExpanded(nextExpanded)
    }
    if (onExpandedChange) {
      onExpandedChange(nextExpanded, recipe)
    }
    if (nextExpanded) {
      runLoadDetails()
    } else if (restoreFocus && isModalMode) {
      triggerRef.current?.focus({ preventScroll: true })
    }
  }

  const handleToggleExpand = () => {
    handleSetExpanded(!isExpanded, { restoreFocus: isExpanded })
  }

  const handleRetry = () => {
    if (onRetryDetails) {
      onRetryDetails(recipe)
    }
    if (onLoadDetails) {
      runLoadDetails()
    }
  }

  const isModalOpen = isModalMode && isExpanded
  useBodyScrollLock(isModalOpen)

  useEffect(() => {
    if (isModalOpen) closeRef.current?.focus({ preventScroll: true })
  }, [isModalOpen])

  useEffect(() => {
    if (!isModalMode || !isExpanded) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!isControlled) {
          setUncontrolledExpanded(false)
        }
        if (onExpandedChange) {
          onExpandedChange(false, recipe)
        }
        triggerRef.current?.focus({ preventScroll: true })
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isModalMode, isExpanded, isControlled, onExpandedChange, recipe])

  const difficultyTone =
    DIFFICULTY_TONES[normalized.difficulty.key] || DIFFICULTY_TONES.default
  const sourceTone =
    SOURCE_TONES[normalized.sourceBadge.kind] || SOURCE_TONES.default

  const actionBarProps = {
    recipe,
    recipeTitle: normalized.title,
    isFavorite,
    favoritePending,
    onToggleFavorite,
    approvalStatus,
    approving,
    rejecting,
    onApprove,
    onReject,
    isPublished,
    publishing,
    onPublish: effectivePublish,
    onEdit,
    deleting,
    onDelete,
    actions,
  }

  const showOuterActionBar = !(isModalMode && isExpanded)

  return (
    <>
      <article
        aria-hidden={isModalMode && isExpanded ? true : undefined}
        data-testid={
          normalized.id !== null
            ? `recipe-card-${normalized.id}`
            : 'recipe-card'
        }
        className={`overflow-hidden rounded-2xl border border-[#e4e8de] bg-white shadow-2xs transition-shadow duration-150 hover:shadow-sm ${className}`}
      >
        <div className="flex w-full flex-col gap-3.5 p-4 sm:flex-row sm:items-stretch">
          {showCover && (
            <div className="group relative h-40 w-full shrink-0 overflow-hidden rounded-xl border border-[#eef1ea] bg-[#f7f9f4] sm:h-28 sm:w-32">
              {canImportPhoto && (
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  data-testid="recipe-photo-input"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              )}

              {showCoverImage ? (
                <>
                  <img
                    src={resolvedCoverSrc}
                    alt={normalized.title}
                    onError={() => setFailedCoverUrl(normalized.coverUrl)}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                  {canImportPhoto && (
                    <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                      <button
                        type="button"
                        disabled={photoUploading}
                        aria-label="Change cover photo"
                        onClick={handleOpenFilePicker}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#253b2d]/85 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-xs transition-colors hover:bg-[#253b2d] disabled:opacity-60"
                      >
                        <Camera className="h-3 w-3" aria-hidden="true" />
                        <span>Change</span>
                      </button>
                      {onDeletePhoto && (
                        <button
                          type="button"
                          disabled={photoUploading}
                          aria-label="Remove cover photo"
                          onClick={() => {
                            setLocalPhotoError('')
                            onDeletePhoto(recipe)
                          }}
                          className="inline-flex items-center justify-center rounded-lg bg-[#b42318]/85 p-1 text-white backdrop-blur-xs transition-colors hover:bg-[#b42318] disabled:opacity-60"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : canImportPhoto ? (
                <button
                  type="button"
                  disabled={photoUploading}
                  data-testid="recipe-cover-upload-button"
                  aria-label="Add cover photo"
                  onClick={handleOpenFilePicker}
                  className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#f4f7ef] px-2 text-center text-[#36583b] transition-colors hover:bg-[#e8f0e2] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#36583b] disabled:opacity-60"
                >
                  <ImagePlus className="h-6 w-6" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-[#36583b]">
                    Add photo
                  </span>
                </button>
              ) : (
                <div
                  data-testid="recipe-cover-placeholder"
                  className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#f4f7ef] px-2 text-center text-[#5f7a61]"
                >
                  <ChefHat className="h-7 w-7" aria-hidden="true" />
                  <span className="text-[11px] font-medium text-[#697065]">
                    No photo
                  </span>
                </div>
              )}

              {photoUploading && (
                <div
                  role="status"
                  aria-label="Uploading photo"
                  className="absolute inset-0 flex items-center justify-center bg-white/75 backdrop-blur-xs"
                >
                  <LoaderCircle
                    className="h-5 w-5 animate-spin text-[#36583b]"
                    aria-hidden="true"
                  />
                </div>
              )}
            </div>
          )}

          <button
            ref={triggerRef}
            type="button"
            aria-haspopup={isModalMode ? 'dialog' : undefined}
            aria-expanded={isExpanded}
            aria-controls={!isModalMode ? detailsRegionId : undefined}
            onClick={handleToggleExpand}
            className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 rounded-xl text-left transition-colors hover:bg-[#fbfaf6]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]"
          >
            <div>
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${sourceTone}`}
                >
                  {normalized.sourceBadge.kind === 'ai' ? (
                    <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <UserRound
                      className="h-3 w-3 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>{normalized.sourceBadge.label}</span>
                </span>

                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#36583b]">
                  <span>{isExpanded && !isModalMode ? 'Hide details' : 'View details'}</span>
                  {isModalMode ? (
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  ) : isExpanded ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
              </div>

              <h3 className="m-0 line-clamp-2 text-base font-bold leading-snug text-[#253b2d]">
                {normalized.title}
              </h3>

              {normalized.description && (
                <p className="m-0 mt-1 line-clamp-2 text-xs leading-relaxed text-[#697065]">
                  {normalized.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
                  normalized.time.isFallback
                    ? 'border-[#e2e8dc] bg-[#f7f9f4] text-[#7a8075]'
                    : 'border-[#e2e8dc] bg-[#f7f9f4] text-[#2e4433]'
                }`}
              >
                <Clock className="h-3.5 w-3.5 text-[#5f7a61]" aria-hidden="true" />
                <span>{normalized.time.label}</span>
              </span>

              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold ${difficultyTone.badge}`}
              >
                {normalized.difficulty.label}
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${
                  normalized.servings.isFallback
                    ? 'border-[#e2e8dc] bg-[#f7f9f4] text-[#7a8075]'
                    : 'border-[#e2e8dc] bg-[#f7f9f4] text-[#2e4433]'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-[#5f7a61]" aria-hidden="true" />
                <span>{normalized.servings.label}</span>
              </span>
            </div>
          </button>
        </div>

        {effectivePhotoError && (
          <div
            role="alert"
            className="mx-4 mb-3 rounded-xl border border-[#f5c2c0] bg-[#fdf2f2] px-3 py-2 text-xs font-medium text-[#b42318]"
          >
            {effectivePhotoError}
          </div>
        )}

        {!isModalMode && isExpanded && (
          <div
            id={detailsRegionId}
            role="region"
            aria-label={`${normalized.title} details`}
            className="border-t border-[#eef1ea] bg-white p-4"
          >
            <RecipeDetailsContent
              normalized={normalized}
              detailsLoading={effectiveLoading}
              detailsError={effectiveError}
              onRetryDetails={
                onRetryDetails || onLoadDetails ? handleRetry : null
              }
            />

            <div className="mt-4 flex justify-end border-t border-[#eef1ea] pt-3">
              <button
                type="button"
                onClick={() => handleSetExpanded(false)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#d8dfd2] bg-white px-3 py-1.5 text-xs font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8]"
              >
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                Collapse details
              </button>
            </div>
          </div>
        )}

        {showOuterActionBar && <RecipeActionBar {...actionBarProps} />}
      </article>

      {isModalMode && isExpanded && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              handleSetExpanded(false, { restoreFocus: true })
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={modalTitleId}
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-white pb-[env(safe-area-inset-bottom)] shadow-xl sm:rounded-[28px] sm:pb-0"
          >
            <header className="flex items-start justify-between gap-3 border-b border-[#eeece4] px-5 py-4">
              <div className="min-w-0 flex-1">
                <span
                  className={`mb-1.5 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${sourceTone}`}
                >
                  {normalized.sourceBadge.kind === 'ai' ? (
                    <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <UserRound
                      className="h-3 w-3 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>{normalized.sourceBadge.label}</span>
                </span>
                <h2
                  id={modalTitleId}
                  className="m-0 text-lg font-bold text-[#253b2d]"
                >
                  {normalized.title}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#e2e8dc] bg-[#f7f9f4] px-2.5 py-0.5 font-medium text-[#2e4433]">
                    <Clock
                      className="h-3.5 w-3.5 text-[#5f7a61]"
                      aria-hidden="true"
                    />
                    <span>{normalized.time.label}</span>
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold ${difficultyTone.badge}`}
                  >
                    {normalized.difficulty.label}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#e2e8dc] bg-[#f7f9f4] px-2.5 py-0.5 font-medium text-[#2e4433]">
                    <Users
                      className="h-3.5 w-3.5 text-[#5f7a61]"
                      aria-hidden="true"
                    />
                    <span>{normalized.servings.label}</span>
                  </span>
                </div>
              </div>

              <button
                ref={closeRef}
                type="button"
                onClick={() => handleSetExpanded(false, { restoreFocus: true })}
                aria-label="Close recipe details"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#697065] hover:bg-[#f2f4ee] hover:text-[#253b2d] focus-visible:outline-2 focus-visible:outline-[#36583b]"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
              {showCoverImage && (
                <div className="mb-4 h-48 w-full overflow-hidden rounded-xl border border-[#eef1ea] bg-[#f7f9f4]">
                  <img
                    src={resolvedCoverSrc}
                    alt={normalized.title}
                    onError={() => setFailedCoverUrl(normalized.coverUrl)}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              {normalized.description && (
                <p className="m-0 mb-4 text-sm leading-relaxed text-[#4f5d50]">
                  {normalized.description}
                </p>
              )}

              <RecipeDetailsContent
                normalized={normalized}
                detailsLoading={effectiveLoading}
                detailsError={effectiveError}
                onRetryDetails={
                  onRetryDetails || onLoadDetails ? handleRetry : null
                }
              />
            </div>

            <RecipeActionBar {...actionBarProps} />
          </div>
        </div>
      )}
    </>
  )
}

export default RecipeCard
