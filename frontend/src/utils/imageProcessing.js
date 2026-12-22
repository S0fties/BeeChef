// Photo resizing and cropping in the browser, before upload.
//
// Phone photos are often 3-8 MB; scaling them to MAX_IMAGE_SIDE and saving
// them as JPEG makes uploads and moderation much faster. All of it is best
// effort: where the browser cannot draw images, the original file is used.

export const MAX_IMAGE_SIDE = 1600
// Profile photos are only shown small, next to names in lists and the feed.
export const MAX_AVATAR_SIDE = 512
const JPEG_QUALITY = 0.85

// Size that fits within max x max, keeping the aspect ratio. Never upscales.
export function fitWithin(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export function toJpegName(name) {
  if (!name) return 'photo.jpg'
  const dot = name.lastIndexOf('.')
  return `${dot > 0 ? name.slice(0, dot) : name}.jpg`
}

function canDecodeImages() {
  return typeof createImageBitmap === 'function'
}

// Applies the camera's EXIF rotation where the browser supports the option.
async function loadBitmap(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return createImageBitmap(file)
  }
}

// A canvas filled with white, so transparent PNGs don't turn black as JPEG.
function whiteCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  return { canvas, context }
}

function canvasToJpeg(canvas, name) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(new File([blob], toJpegName(name), { type: 'image/jpeg' }))
          : reject(new Error('Could not encode the photo')),
      'image/jpeg',
      JPEG_QUALITY,
    )
  })
}

// Scales a photo down for upload. Returns the original if it cannot be
// processed or if the result would not be smaller.
export async function prepareForUpload(file, maxSide = MAX_IMAGE_SIDE) {
  if (!canDecodeImages()) return file
  try {
    const bitmap = await loadBitmap(file)
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxSide)
    const { canvas, context } = whiteCanvas(width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const smaller = await canvasToJpeg(canvas, file.name)
    return smaller.size < file.size ? smaller : file
  } catch {
    return file
  }
}

// Cuts `area` (pixels, as reported by react-easy-crop for the rotated photo)
// out of the photo turned by `rotation` degrees, a multiple of 90.
export async function cropImage(file, area, rotation = 0) {
  const bitmap = await loadBitmap(file)
  const sideways = rotation % 180 !== 0
  const stage = document.createElement('canvas')
  stage.width = sideways ? bitmap.height : bitmap.width
  stage.height = sideways ? bitmap.width : bitmap.height
  const stageContext = stage.getContext('2d')
  stageContext.translate(stage.width / 2, stage.height / 2)
  stageContext.rotate((rotation * Math.PI) / 180)
  stageContext.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2)
  bitmap.close?.()

  const { width, height } = fitWithin(area.width, area.height, MAX_IMAGE_SIDE)
  const { canvas, context } = whiteCanvas(width, height)
  context.drawImage(stage, area.x, area.y, area.width, area.height, 0, 0, width, height)
  return canvasToJpeg(canvas, file.name)
}
