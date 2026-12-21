import { fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useEscapeKey } from '../src/hooks/useEscapeKey.js'

function Overlay({ onEscape, enabled }) {
  useEscapeKey(onEscape, enabled)
  return <div>overlay</div>
}

describe('useEscapeKey', () => {
  const outerListener = vi.fn()

  afterEach(() => {
    window.removeEventListener('keydown', outerListener)
    outerListener.mockReset()
  })

  it('calls the handler on Escape and keeps the key from reaching the dialog below', () => {
    const onEscape = vi.fn()
    window.addEventListener('keydown', outerListener)
    render(<Overlay onEscape={onEscape} />)

    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(onEscape).toHaveBeenCalledTimes(1)
    expect(outerListener).not.toHaveBeenCalled()
  })

  it('ignores other keys', () => {
    const onEscape = vi.fn()
    window.addEventListener('keydown', outerListener)
    render(<Overlay onEscape={onEscape} />)

    fireEvent.keyDown(document.body, { key: 'Enter' })

    expect(onEscape).not.toHaveBeenCalled()
    expect(outerListener).toHaveBeenCalledTimes(1)
  })

  it('does nothing while disabled', () => {
    const onEscape = vi.fn()
    render(<Overlay onEscape={onEscape} enabled={false} />)

    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(onEscape).not.toHaveBeenCalled()
  })

  it('uses the latest handler after a re-render', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = render(<Overlay onEscape={first} />)
    rerender(<Overlay onEscape={second} />)

    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('stops listening after unmount', () => {
    const onEscape = vi.fn()
    const { unmount } = render(<Overlay onEscape={onEscape} />)
    unmount()

    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(onEscape).not.toHaveBeenCalled()
  })
})
