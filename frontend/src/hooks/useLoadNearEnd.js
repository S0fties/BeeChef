import { useEffect, useRef } from 'react'

// How far below the screen the next page starts loading.
const LOAD_AHEAD = '600px'

export const canLoadNearEnd = () => typeof IntersectionObserver === 'function'

/**
 * Infinite scroll: calls onNearEnd when the returned ref's element comes
 * within LOAD_AHEAD of the screen. Pass enabled = false while a page is
 * loading or after an error. Enabling it again checks the position afresh,
 * so a short page that leaves the end in view loads the next one too.
 */
export function useLoadNearEnd(onNearEnd, enabled) {
  const endRef = useRef(null)
  const handler = useRef(onNearEnd)

  useEffect(() => {
    handler.current = onNearEnd
  }, [onNearEnd])

  useEffect(() => {
    if (!enabled || !endRef.current || !canLoadNearEnd()) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) handler.current()
      },
      { rootMargin: `0px 0px ${LOAD_AHEAD} 0px` },
    )
    observer.observe(endRef.current)
    return () => observer.disconnect()
  }, [enabled])

  return endRef
}
