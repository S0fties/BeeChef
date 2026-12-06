import { useEffect, useState } from 'react'
import { api } from '../services/api'

/**
 * Downloads an image from a protected endpoint and returns a local object URL
 * that an <img> can use. The URL is revoked when the path changes or the
 * component unmounts, so the browser can free the memory.
 *
 * status is 'idle' (no path), 'loading', 'loaded' or 'error'.
 */
export function useAuthorizedImage(path) {
  const [image, setImage] = useState({ path: null, src: null, failed: false })

  useEffect(() => {
    if (!path) return undefined

    let active = true
    let objectUrl = null
    api
      .fetchImage(path)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setImage({ path, src: objectUrl, failed: false })
      })
      .catch(() => {
        if (active) setImage({ path, src: null, failed: true })
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path])

  if (!path) return { src: null, status: 'idle' }
  // Ignore a result that still belongs to the previous path.
  if (image.path !== path) return { src: null, status: 'loading' }
  if (image.failed) return { src: null, status: 'error' }
  return { src: image.src, status: 'loaded' }
}
