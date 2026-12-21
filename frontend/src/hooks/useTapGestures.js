import { useCallback, useEffect, useRef } from 'react'

export const DOUBLE_TAP_MS = 250

/**
 * Tells a single tap from a double tap on the same target, like photo apps:
 * a single tap waits briefly in case a second one follows. Phones don't send
 * a reliable dblclick event, so this works from plain clicks.
 *
 * Returns a handler to call with the tapped target's key on every click.
 */
export function useTapGestures({ onTap, onDoubleTap, delay = DOUBLE_TAP_MS }) {
  const pending = useRef(null)

  useEffect(() => () => clearTimeout(pending.current?.timer), [])

  return useCallback(
    (key) => {
      const previous = pending.current
      if (previous) clearTimeout(previous.timer)

      if (previous?.key === key) {
        pending.current = null
        onDoubleTap?.(key)
        return
      }

      pending.current = {
        key,
        timer: setTimeout(() => {
          pending.current = null
          onTap?.(key)
        }, delay),
      }
    },
    [onTap, onDoubleTap, delay],
  )
}
