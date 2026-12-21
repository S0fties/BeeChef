import { useEffect, useRef } from 'react'

/**
 * Calls onEscape when Escape is pressed while `enabled`, and stops the key
 * there. Overlays opened on top of a dialog (photo editor, photo viewer) use
 * it so Escape closes only them; the dialog's own window listener never sees
 * the key, because this one runs first, on the document in the capture phase.
 */
export function useEscapeKey(onEscape, enabled = true) {
  const handler = useRef(onEscape)

  useEffect(() => {
    handler.current = onEscape
  }, [onEscape])

  useEffect(() => {
    if (!enabled) return undefined
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      handler.current()
    }
    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [enabled])
}
