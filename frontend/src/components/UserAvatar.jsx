import { useEffect, useState } from 'react'
import { get_user_photo } from '../api/user_pp.js'

/**
 * A user's profile photo, or their initial when they have none.
 *
 * The photo endpoint needs the login token, so the image is fetched as a blob
 * instead of being used as a plain <img src>. Only users with `hasPhoto` are
 * fetched, so people without a photo cost no request.
 */
function UserAvatar({ userId, userName, hasPhoto, className = 'h-8 w-8 rounded-lg' }) {
  // Tied to the user it was loaded for, so a stale photo is never shown for someone else.
  const [photo, setPhoto] = useState({ userId: null, url: '' })

  useEffect(() => {
    if (!hasPhoto || typeof URL.createObjectURL !== 'function') return undefined
    let url = ''
    let ignore = false
    get_user_photo(userId)
      .then((blob) => {
        if (ignore) return
        url = URL.createObjectURL(blob)
        setPhoto({ userId, url })
      })
      .catch(() => {}) // the initial stays
    return () => {
      ignore = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [userId, hasPhoto])

  const src = hasPhoto && photo.userId === userId ? photo.url : ''

  return src ? (
    <img src={src} alt="" aria-hidden="true" className={`${className} shrink-0 object-cover`} />
  ) : (
    <span
      aria-hidden="true"
      className={`${className} flex shrink-0 items-center justify-center bg-[#f6ecc9] text-xs font-bold text-[#7a5d12]`}
    >
      {(userName || '?').charAt(0).toUpperCase()}
    </span>
  )
}

export default UserAvatar
