import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'

const arrowClass =
  'absolute top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#253b2d] shadow-sm transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]'

function Slide({ photo, label }) {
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

  return (
    <div className={frame}>
      {photo.src ? (
        <img src={photo.src} alt={label} className="h-full w-full object-cover" />
      ) : (
        <div aria-hidden="true" className="h-full w-full animate-pulse bg-[#edf2e8]" />
      )}
    </div>
  )
}

// Swipeable photo strip with arrow buttons and dots, like most social apps.
// Swiping scrolls natively (scroll-snap); the arrows scroll by one photo and
// the scroll position tells which photo is in view.
function PhotoCarousel({ photos, keys }) {
  const trackRef = useRef(null)
  const [index, setIndex] = useState(0)
  const count = photos.length
  const several = count > 1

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
            <Slide key={keys[position]} photo={photo} label={`Photo ${position + 1} of ${count}`} />
          ))}
        </div>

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
    </div>
  )
}

export default PhotoCarousel
