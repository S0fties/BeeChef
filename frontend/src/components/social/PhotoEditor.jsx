import { useCallback, useState } from 'react'
import Cropper from 'react-easy-crop'
import { LoaderCircle, RotateCw } from 'lucide-react'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { cropImage } from '../../utils/imageProcessing'

const ASPECTS = [
  { label: 'Square', value: 1 },
  { label: 'Portrait 4:5', value: 4 / 5 },
  { label: 'Landscape 4:3', value: 4 / 3 },
]

const controlClass =
  'rounded-full px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50'

// Full-screen editor for one photo: drag to place it, pinch or use the slider
// to zoom, turn it a quarter at a time and pick a crop shape. Done hands back
// a new, cropped JPEG file; the original is left untouched.
function PhotoEditor({ file, src, onDone, onCancel }) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [aspect, setAspect] = useState(ASPECTS[0].value)
  const [area, setArea] = useState(null)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')

  useEscapeKey(onCancel, !applying)

  const handleCropComplete = useCallback((_, pixels) => setArea(pixels), [])

  const handleDone = async () => {
    if (!area || applying) return
    setApplying(true)
    setError('')
    try {
      onDone(await cropImage(file, area, rotation))
    } catch {
      setError("Couldn't edit this photo. Please try again.")
      setApplying(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit photo"
      className="fixed inset-0 z-50 flex flex-col bg-[#101a13] pb-[env(safe-area-inset-bottom)] text-white"
    >
      <div className="relative min-h-0 flex-1">
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          aspect={aspect}
          minZoom={1}
          maxZoom={3}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={handleCropComplete}
        />
      </div>

      <div className="space-y-3 bg-[#17251c] px-4 pb-4 pt-3">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {ASPECTS.map(({ label, value }) => (
            <button
              key={label}
              type="button"
              aria-pressed={aspect === value}
              onClick={() => setAspect(value)}
              disabled={applying}
              className={`${controlClass} ${
                aspect === value ? 'bg-white text-[#253b2d]' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-label="Rotate"
            onClick={() => setRotation((current) => (current + 90) % 360)}
            disabled={applying}
            className={`${controlClass} inline-flex items-center gap-1 bg-white/10 text-white hover:bg-white/20`}
          >
            <RotateCw aria-hidden="true" size={14} />
            <span aria-hidden="true">Rotate</span>
          </button>
        </div>

        <label className="flex items-center gap-3 text-xs font-semibold">
          <span>Zoom</span>
          <input
            type="range"
            aria-label="Zoom"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            disabled={applying}
            className="flex-1 accent-white"
          />
        </label>

        {error && (
          <p role="alert" className="m-0 rounded-xl bg-[#fff1ed] px-3 py-2 text-sm text-[#a33d2c]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={applying}
            className="h-11 rounded-2xl px-4 text-sm font-semibold text-white/80 transition hover:bg-white/10 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDone}
            disabled={applying || !area}
            className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 text-sm font-semibold text-[#253b2d] transition hover:bg-[#edf2e8] disabled:opacity-60"
          >
            {applying && <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />}
            {applying ? 'Applying...' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default PhotoEditor
