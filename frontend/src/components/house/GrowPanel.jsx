import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'

const SPRING = { type: 'spring', stiffness: 380, damping: 34 }

const corners = (radius) => ({
  borderTopLeftRadius: radius,
  borderTopRightRadius: radius,
  borderBottomLeftRadius: radius,
  borderBottomRightRadius: radius,
})

/**
 * A button that grows into a panel (about 60% of the screen height) while the
 * rest of the screen is dimmed and blurred. Shared by the household bar, the
 * "Create house" button and the "Invite" button.
 *
 * `trigger` is the content of the closed button. `children` is the content of
 * the panel; it can be a function that receives `close`.
 */
function GrowPanel({
  label,
  trigger,
  children,
  title,
  subtitle,
  disabled = false,
  anchorClassName = '',
  triggerClassName = '',
  contentClassName = '',
  surfaceClassName = 'border border-[#dfe3d8] bg-white shadow-sm',
  panelClassName = '',
  panelSurfaceClassName = 'border border-[#e3e7dc] bg-white',
  triggerRadius = corners(12),
  panelRadius = corners(24),
}) {
  // Each instance needs its own id, because several panels can live on one page.
  const surfaceId = useId()
  const [open, setOpen] = useState(false)
  // Distance from the viewport top to the closed button, so the panel grows from the same spot.
  const [top, setTop] = useState(0)
  const anchorRef = useRef(null)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)
  const wasOpenRef = useRef(false)
  const close = useCallback(() => {
    setOpen(false)
  }, [])

  const openPanel = () => {
    const rect = anchorRef.current?.getBoundingClientRect()
    // The panel is 60dvh tall, so its top can be at most 40% down and still fit on screen.
    const maxTop = window.innerHeight * 0.4
    setTop(Math.min(Math.max(0, rect?.top ?? 0), maxTop))
    setOpen(true)
  }

  // Escape closes, body scroll is locked while open.
  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') close()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, close])

// Focus the marked item when opening, and restore focus to the trigger when closing.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true
      const panel = panelRef.current
      const target = panel?.querySelector('[data-autofocus]') ?? panel?.querySelector('input')
      target?.focus({ preventScroll: true })
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false
      triggerRef.current?.focus({ preventScroll: true })
    }
  }, [open])

  return (
    <MotionConfig reducedMotion="user">
      <div ref={anchorRef} className={`relative min-w-0 max-w-full ${anchorClassName}`}>
        <button
          ref={triggerRef}
          type="button"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={disabled}
          onClick={openPanel}
          className={`relative flex max-w-full items-center disabled:cursor-not-allowed disabled:opacity-50 ${triggerClassName}`}
        >
          {!open && (
            <motion.span
              layoutId={surfaceId}
              transition={SPRING}
              style={triggerRadius}
              className={`absolute inset-0 ${surfaceClassName}`}
            />
          )}
          <span
            className={`relative flex min-w-0 items-center gap-2 transition-opacity ${contentClassName} ${
              open ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {trigger}
          </span>
        </button>
      </div>

      {createPortal(
        <AnimatePresence>
          {open && (
            <>
              <motion.div
                key="backdrop"
                data-testid="grow-panel-backdrop"
                aria-hidden="true"
                onClick={close}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm"
              />
              <div
                key="panel-wrap"
                className="pointer-events-none fixed inset-0 z-50 flex items-start justify-center px-4"
                style={{ paddingTop: top }}
              >
                <motion.div
                  ref={panelRef}
                  layoutId={surfaceId}
                  transition={SPRING}
                  style={panelRadius}
                  role="dialog"
                  aria-modal="true"
                  aria-label={label}
                  className={`pointer-events-auto flex h-[60dvh] w-full max-w-[480px] flex-col overflow-hidden shadow-xl ${panelSurfaceClassName} ${panelClassName}`}
                >
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: { delay: 0.12, duration: 0.15 } }}
                    exit={{ opacity: 0, transition: { duration: 0.08 } }}
                    className="flex min-h-0 flex-1 flex-col"
                  >
                    {(title || subtitle) && (
                      <div className="border-b border-[#eeefe8] px-5 py-4">
                        {title && <p className="m-0 text-base font-bold text-[#253b2d]">{title}</p>}
                        {subtitle && (
                          <p className="m-0 mt-0.5 truncate text-xs text-[#81867c]">{subtitle}</p>
                        )}
                      </div>
                    )}
                    <div className="min-h-0 flex-1 overflow-y-auto">
                      {typeof children === 'function' ? children(close) : children}
                    </div>
                  </motion.div>
                </motion.div>
              </div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </MotionConfig>
  )
}

export default GrowPanel