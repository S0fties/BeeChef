import { lazy, Suspense, useState } from 'react'
import { ChevronLeft, ChevronRight, Crop, X } from 'lucide-react'
import { useEscapeKey } from '../../hooks/useEscapeKey'

// The editor and the viewer (with their libraries) are downloaded only when
// first used, so they add nothing to the first page load.
const PhotoEditor = lazy(() => import('./PhotoEditor.jsx'))
const PhotoViewer = lazy(() => import('./PhotoViewer.jsx'))

const tileButton =
  'flex h-6 w-6 items-center justify-center rounded-full bg-white/90 shadow-sm transition hover:bg-white disabled:opacity-50'

// Preview tiles for photos picked in a form: tap to see one full screen, crop
// or rotate it, move it earlier or later, or remove it. Renders only the
// tiles, so a form can put them in its own grid next to other tiles.
// `offset` is how many photos come before these, for the numbering.
function PhotoDraftGrid({ photos, offset = 0, disabled = false, onRemove, onMove, onReplace }) {
  const [viewerIndex, setViewerIndex] = useState(null)
  const [editingIndex, setEditingIndex] = useState(null)
  const editing = editingIndex != null ? photos[editingIndex] : null

  useEscapeKey(() => setViewerIndex(null), viewerIndex != null)

  return (
    <>
      {photos.map((photo, index) => {
        const number = offset + index + 1
        return (
          <div
            key={photo.url}
            className="relative aspect-square overflow-hidden rounded-xl border border-[#eef1ea] bg-[#f4f7ef]"
          >
            <button
              type="button"
              onClick={() => setViewerIndex(index)}
              aria-label={`View photo ${number}`}
              className="block h-full w-full cursor-zoom-in"
            >
              <img src={photo.url} alt={`Photo ${number} preview`} className="h-full w-full object-cover" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(index)}
              disabled={disabled}
              aria-label={`Remove photo ${number}`}
              className={`${tileButton} absolute right-1 top-1 text-[#a33d2c]`}
            >
              <X aria-hidden="true" size={14} />
            </button>
            <div className="absolute inset-x-1 bottom-1 flex items-center justify-between">
              {index > 0 ? (
                <button
                  type="button"
                  onClick={() => onMove(index, -1)}
                  disabled={disabled}
                  aria-label={`Move photo ${number} earlier`}
                  className={`${tileButton} text-[#36583b]`}
                >
                  <ChevronLeft aria-hidden="true" size={14} />
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setEditingIndex(index)}
                disabled={disabled}
                aria-label={`Edit photo ${number}`}
                className={`${tileButton} text-[#36583b]`}
              >
                <Crop aria-hidden="true" size={13} />
              </button>
              {index < photos.length - 1 ? (
                <button
                  type="button"
                  onClick={() => onMove(index, 1)}
                  disabled={disabled}
                  aria-label={`Move photo ${number} later`}
                  className={`${tileButton} text-[#36583b]`}
                >
                  <ChevronRight aria-hidden="true" size={14} />
                </button>
              ) : (
                <span />
              )}
            </div>
          </div>
        )
      })}

      {editing && (
        <Suspense fallback={null}>
          <PhotoEditor
            file={editing.file}
            src={editing.url}
            onCancel={() => setEditingIndex(null)}
            onDone={(edited) => {
              onReplace(editingIndex, edited)
              setEditingIndex(null)
            }}
          />
        </Suspense>
      )}

      {viewerIndex != null && (
        <Suspense fallback={null}>
          <PhotoViewer
            photos={photos.map((photo) => ({ src: photo.url }))}
            index={viewerIndex}
            onClose={() => setViewerIndex(null)}
          />
        </Suspense>
      )}
    </>
  )
}

export default PhotoDraftGrid
