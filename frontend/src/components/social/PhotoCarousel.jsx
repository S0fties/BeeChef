import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, ImageOff, ThumbsUp } from 'lucide-react'
import { useTapGestures } from '../../hooks/useTapGestures'

// The viewer (and its lightbox library) is only downloaded the first time a
// photo is opened, so it does not slow down the first page load.
const PhotoViewer = lazy(() => import('./PhotoViewer.jsx'))

const BURST_MS = 700

const arrowClass =
  'absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#253b2d] shadow-sm transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]'

function Slide({ photo, label, onTap }) {
  const frame =
    'aspect-[4/3] w-full shrink-0 snap-center overflow-hidden bg-[#f4f7ef]'

  if (photo.status === 'error') {
    return (
      <div className={`${frame} flex flex-col items-center justify-center gap-1.5 text-[#697065]`}>
        <ImageOff aria-hidden="true" size={22} />
        <span className="text-xs font-medium">Photo unavailable</span>
      </div>
    )
  }

  if (!photo.src) {
    return (
      <div className={frame}>
        <div aria-hidden="true" className="h-full w-full animate-pulse bg-[#edf2e8]" />
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onTap}
      aria-label={`View ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
      className={`${frame} block cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#36583b]`}
    >
      <img src={photo.src} alt={label} draggable={false} className="h-full w-full object-cover" />
    </button>
  )
}

// Swipeable photo strip with arrow buttons and dots, like most social apps.
// Swiping scrolls natively (scroll-snap); the arrows scroll by one photo and
// the scroll position tells which photo is in view. A tap opens the photo
// full screen and a double tap calls onDoubleTap (used to like the post).
function PhotoCarousel({ photos, keys, onDoubleTap }) {
  const trackRef = useRef(null)
  const [index, setIndex] = useState(0)
  const [viewerIndex, setViewerIndex] = useState(null)
  const [burst, setBurst] = useState(0)
  const count = photos.length
  const several = count > 1

  const handleTap = useTapGestures({
    onTap: setViewerIndex,
    onDoubleTap: () => {
      setBurst((current) => current + 1)
      onDoubleTap?.()
    },
  })

  useEffect(() => {
    if (!burst) return undefined
    const timer = setTimeout(() => setBurst(0), BURST_MS)
    return () => clearTimeout(timer)
  }, [burst])

  const goTo = (next) => {
    const target = Math.min(Math.max(next, 0), count - 1)
    setIndex(target)
    const track = trackRef.current
    track?.scrollTo?.({ left: target * track.clientWidth, behavior: 'smooth' })
  }

  const handleScroll = (event) => {
    const { scrollLeft, clientWidth } = event.currentTarget
    if (!clientWidth) return
    setIndex(Math.min(Math.max(Math.round(scrollLeft / clientWidth), 0), count - 1))
  }

  return (
    <div className="mt-3">
      <div className="relative overflow-hidden rounded-xl border border-[#eef1ea]">
        <div
          ref={trackRef}
          role="group"
          aria-label="Photos"
          onScroll={several ? handleScroll : undefined}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {photos.map((photo, position) => (
            <Slide
              key={keys[position]}
              photo={photo}
              label={`Photo ${position + 1} of ${count}`}
              onTap={() => handleTap(position)}
            />
          ))}
        </div>

        <AnimatePresence>
          {burst > 0 && (
            <motion.div
              key={burst}
              data-testid="like-burst"
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.2 }}
              transition={{ type: 'spring', stiffness: 400, damping: 18 }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center text-white drop-shadow-lg"
            >
              <ThumbsUp size={72} strokeWidth={1.6} fill="currentColor" />
            </motion.div>
          )}
        </AnimatePresence>

        {several && index > 0 && (
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            aria-label="Previous photo"
            className={`${arrowClass} left-2`}
          >
            <ChevronLeft aria-hidden="true" size={18} />
          </button>
        )}
        {several && index < count - 1 && (
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            aria-label="Next photo"
            className={`${arrowClass} right-2`}
          >
            <ChevronRight aria-hidden="true" size={18} />
          </button>
        )}
      </div>

      {several && (
        <>
          <div aria-hidden="true" className="mt-2 flex justify-center gap-1.5">
            {photos.map((_, position) => (
              <span
                key={keys[position]}
                data-testid="photo-dot"
                data-active={position === index}
                className={`h-1.5 w-1.5 rounded-full transition-colors ${
                  position === index ? 'bg-[#36583b]' : 'bg-[#36583b]/25'
                }`}
              />
            ))}
          </div>
          <p className="sr-only" aria-live="polite">
            Showing photo {index + 1} of {count}
          </p>
        </>
      )}

      {viewerIndex != null && (
        <Suspense fallback={null}>
          <PhotoViewer photos={photos} index={viewerIndex} onClose={() => setViewerIndex(null)} />
        </Suspense>
      )}
    </div>
  )
}

export default PhotoCarousel
