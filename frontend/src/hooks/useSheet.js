import { useEffect, useRef } from 'react'
import { useBodyScrollLock } from './useBodyScrollLock'

// Sheets can lie on top of each other (comments, a profile, a recipe). The one
// opened last comes last in the document.
function isTopSheet(element) {
  const open = document.querySelectorAll('[aria-modal="true"]')
  return open[open.length - 1] === element
}

/**
 * What every bottom sheet needs: the page behind it does not scroll, Escape
 * closes only the top sheet, and focus moves in and back out again.
 *
 * Returns refs for the dialog element and its close button. The close button
 * gets the focus, not a text box: on a phone that would open the keyboard.
 */
export function useSheet(onClose) {
  const sheetRef = useRef(null)
  const closeRef = useRef(null)
  const close = useRef(onClose)

  useBodyScrollLock(true)

  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus({ preventScroll: true })
    return () => opener?.focus?.({ preventScroll: true })
  }, [])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && isTopSheet(sheetRef.current)) close.current()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return { sheetRef, closeRef }
}
