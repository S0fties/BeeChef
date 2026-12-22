import { useEffect, useRef, useState } from 'react'

// Start early enough that photos are usually ready when they scroll into view.
const LOOK_AHEAD = '800px'

/**
 * Returns [ref, isNear]. isNear turns true once the ref's element comes within
 * LOOK_AHEAD of the screen, and then stays true.
 */
export function useNearScreen() {
  const ref = useRef(null)
  const [isNear, setIsNear] = useState(() => typeof IntersectionObserver !== 'function')

  useEffect(() => {
    if (isNear || !ref.current) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setIsNear(true)
      },
      { rootMargin: `${LOOK_AHEAD} 0px` },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [isNear])

  return [ref, isNear]
}
