import { useEffect, useState } from 'react'
import { api } from '../services/api'

/**
 * Downloads images from protected endpoints (an <img> cannot send the auth
 * header) and returns one { src, status } per path, in the same order.
 * status is 'loading', 'loaded' or 'error'; src is a local object URL.
 *
 * With enabled = false nothing is downloaded yet and every image stays 'loading'.
 *
 * Object URLs are revoked when the paths change or the component unmounts,
 * so the browser can free the memory.
 */
export function useAuthorizedImages(paths, enabled = true) {
  // A string key keeps the effect from re-running when the caller passes a
  // new array with the same paths.
  const key = paths.join('\n')
  const [loaded, setLoaded] = useState({ key: null, byPath: {} })

  useEffect(() => {
    if (!key || !enabled) return undefined

    let active = true
    const objectUrls = []
    const save = (path, image) =>
      setLoaded((current) => ({
        key,
        byPath: { ...(current.key === key ? current.byPath : {}), [path]: image },
      }))

    key.split('\n').forEach((path) => {
      api
        .fetchImage(path)
        .then((blob) => {
          if (!active) return
          const src = URL.createObjectURL(blob)
          objectUrls.push(src)
          save(path, { src, failed: false })
        })
        .catch(() => {
          if (active) save(path, { src: null, failed: true })
        })
    })

    return () => {
      active = false
      objectUrls.forEach((src) => URL.revokeObjectURL(src))
    }
  }, [key, enabled])

  return paths.map((path) => {
    // Ignore results that still belong to a previous set of paths.
    const image = loaded.key === key ? loaded.byPath[path] : undefined
    if (!image) return { src: null, status: 'loading' }
    if (image.failed) return { src: null, status: 'error' }
    return { src: image.src, status: 'loaded' }
  })
}
