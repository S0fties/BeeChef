import { useCallback, useEffect, useRef, useState } from 'react'

// Same limits as the backend, so most mistakes are caught before uploading.
export const PHOTO_MAX_COUNT = 4
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const PHOTO_MAX_BYTES = 10 * 1024 * 1024

/**
 * Photos picked in a form but not uploaded yet, each with a preview URL.
 * Shared by the share and edit forms.
 *
 * add(files, room) checks type and size, keeps at most `room` new photos and
 * returns an error message, or '' when every file was taken. Preview URLs
 * are revoked when a photo is removed or replaced and when the form closes.
 */
export function usePhotoDrafts() {
  const [photos, setPhotos] = useState([])
  const previewUrls = useRef(new Set())

  useEffect(() => {
    const urls = previewUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const preview = (file) => {
    const url = URL.createObjectURL(file)
    previewUrls.current.add(url)
    return { file, url }
  }

  const release = (url) => {
    URL.revokeObjectURL(url)
    previewUrls.current.delete(url)
  }

  const add = useCallback((files, room) => {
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
    if (valid.length > room) message = `You can add up to ${PHOTO_MAX_COUNT} photos.`

    const added = valid.slice(0, Math.max(room, 0)).map(preview)
    if (added.length > 0) setPhotos((current) => [...current, ...added])
    return message
  }, [])

  // Side effects stay outside the state updaters, which React may run twice.
  const remove = useCallback(
    (index) => {
      release(photos[index].url)
      setPhotos(photos.filter((_, position) => position !== index))
    },
    [photos],
  )

  const move = useCallback((index, step) => {
    setPhotos((current) => {
      const target = index + step
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }, [])

  const replace = useCallback(
    (index, file) => {
      release(photos[index].url)
      const edited = preview(file)
      setPhotos(photos.map((photo, position) => (position === index ? edited : photo)))
    },
    [photos],
  )

  return { photos, add, remove, move, replace }
}
