import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'

const CHECK_INTERVAL_MS = 30_000

/**
 * Returns [count, markSeen]: how many posts friends have shared since the
 * Friends Feed was last opened, and a function that clears that number.
 *
 * The number is only a hint, so failed requests are ignored; the next check
 * puts it right.
 */
export function useUnseenFriendPosts() {
  const [count, setCount] = useState(0)
  // Bumped by markSeen, so an answer that was already on its way cannot bring
  // the old number back.
  const version = useRef(0)

  useEffect(() => {
    let active = true
    const check = async () => {
      if (document.hidden) return
      const startedAt = version.current
      try {
        const result = await api.countUnseenFriendPosts()
        if (active && version.current === startedAt) setCount(result.count)
      } catch {
        // Keep the current number.
      }
    }

    check()
    const timer = setInterval(check, CHECK_INTERVAL_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  const markSeen = useCallback(async () => {
    version.current += 1
    setCount(0)
    try {
      await api.markFriendPostsSeen()
    } catch {
      // The number comes back with the next check.
    } finally {
      // Also drop checks that were answered before the server cleared it.
      version.current += 1
    }
  }, [])

  return [count, markSeen]
}
