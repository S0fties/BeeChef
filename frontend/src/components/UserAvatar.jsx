import { useEffect, useState } from 'react'
import { get_user_photo } from '../api/user_pp.js'

// Photos in use right now, by user id. A feed can show the same person many
// times; all their avatars share one download, which is freed with the last one.
const sharedPhotos = new Map()

function acquirePhoto(userId) {
  let photo = sharedPhotos.get(userId)
  if (!photo) {
    photo = {
      users: 0,
      url: get_user_photo(userId).then((blob) => URL.createObjectURL(blob)),
    }
    sharedPhotos.set(userId, photo)
  }
  photo.users += 1
  return photo
}

function releasePhoto(userId, photo) {
  photo.users -= 1
  if (photo.users > 0) return
  sharedPhotos.delete(userId)
  photo.url.then((url) => URL.revokeObjectURL(url)).catch(() => {})
}

/**
 * A user's profile photo, or their initial when they have none.
 *
 * The photo endpoint needs the login token, so the image is fetched as a blob
 * instead of being used as a plain <img src>. Only users with `hasPhoto` are
 * fetched, so people without a photo cost no request.
 */
function UserAvatar({
  userId,
  userName,
  hasPhoto,
  className = 'h-8 w-8 rounded-lg',
  initialClassName = 'bg-[#f6ecc9] text-xs text-[#7a5d12]',
}) {
  // Tied to the user it was loaded for, so a stale photo is never shown for someone else.
  const [photo, setPhoto] = useState({ userId: null, url: '' })

  useEffect(() => {
    if (!hasPhoto || typeof URL.createObjectURL !== 'function') return undefined
    let ignore = false
    const shared = acquirePhoto(userId)
    shared.url
      .then((url) => {
        if (!ignore) setPhoto({ userId, url })
      })
      .catch(() => {}) // the initial stays
    return () => {
      ignore = true
      releasePhoto(userId, shared)
    }
  }, [userId, hasPhoto])

  const src = hasPhoto && photo.userId === userId ? photo.url : ''

  return src ? (
    <img src={src} alt="" aria-hidden="true" className={`${className} shrink-0 object-cover`} />
  ) : (
    <span
      aria-hidden="true"
      className={`${className} flex shrink-0 items-center justify-center font-bold ${initialClassName}`}
    >
      {(userName || '?').charAt(0).toUpperCase()}
    </span>
  )
}

export default UserAvatar
