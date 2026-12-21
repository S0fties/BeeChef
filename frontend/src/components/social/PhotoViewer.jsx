import Lightbox from 'yet-another-react-lightbox'
import Zoom from 'yet-another-react-lightbox/plugins/zoom'
import 'yet-another-react-lightbox/styles.css'

// Full-screen photo viewer: swipe between photos, pinch, double tap or scroll
// to zoom, and pull down or tap outside to close.
//
// photos are { src } entries from useAuthorizedImages; ones that have not
// loaded yet are skipped. index is the photo to open on, or null when closed.
function PhotoViewer({ photos, index, onClose }) {
  const loaded = photos
    .map((photo, position) => ({ ...photo, position }))
    .filter((photo) => photo.src)
  const slides = loaded.map((photo) => ({
    src: photo.src,
    alt: `Photo ${photo.position + 1} of ${photos.length}`,
  }))
  const start = Math.max(
    0,
    loaded.findIndex((photo) => photo.position === index),
  )

  return (
    <Lightbox
      open={index != null && slides.length > 0}
      close={onClose}
      index={start}
      slides={slides}
      plugins={[Zoom]}
      zoom={{ maxZoomPixelRatio: 3, scrollToZoom: true }}
      carousel={{ finite: true }}
      controller={{ closeOnPullDown: true, closeOnBackdropClick: true }}
      styles={{ container: { backgroundColor: 'rgba(23, 37, 28, 0.94)' } }}
    />
  )
}

export default PhotoViewer
