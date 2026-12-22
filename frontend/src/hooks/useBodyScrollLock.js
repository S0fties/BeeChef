import { useEffect } from 'react'

/** Keeps the page behind an open sheet or dialog from scrolling. */
export function useBodyScrollLock(locked) {
  useEffect(() => {
    if (!locked) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [locked])
}
