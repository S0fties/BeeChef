import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyTextToClipboard, formatShoppingListForCopy } from '../src/utils/shoppingText.js'

describe('formatShoppingListForCopy', () => {
  it('writes one line per item with its amount', () => {
    const text = formatShoppingListForCopy([
      { item: { name: 'Tomatoes' }, quantity: 2, unit: 'kg' },
      { item: { name: 'Eggs' }, quantity: 6, unit: 'piece' },
    ])

    expect(text).toBe('- Tomatoes (2 kg)\n- Eggs (6 piece)')
  })

  it('leaves out the amount when no quantity is set', () => {
    expect(formatShoppingListForCopy([{ item: { name: 'Salt' }, quantity: null }])).toBe('- Salt')
  })

  it('keeps a zero quantity and an amount without a unit', () => {
    const text = formatShoppingListForCopy([
      { item: { name: 'Lemons' }, quantity: 3, unit: null },
      { item: { name: 'Butter' }, quantity: 0, unit: 'g' },
    ])

    expect(text).toBe('- Lemons (3)\n- Butter (0 g)')
  })

  it('reads archived trip items, which carry item_name instead of item', () => {
    expect(formatShoppingListForCopy([{ item_name: 'Milk', quantity: 1, unit: 'l' }])).toBe(
      '- Milk (1 l)',
    )
  })

  it('skips entries without a name', () => {
    expect(formatShoppingListForCopy([{ quantity: 1 }, { item: { name: 'Rice' } }])).toBe('- Rice')
  })

  it('returns an empty string for an empty or missing list', () => {
    expect(formatShoppingListForCopy([])).toBe('')
    expect(formatShoppingListForCopy(null)).toBe('')
  })
})

describe('copyTextToClipboard', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    delete document.execCommand
  })

  it('copies through the Clipboard API when it is available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await expect(copyTextToClipboard('- Rice')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('- Rice')
  })

  it('falls back to a hidden textarea when the Clipboard API fails', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
    document.execCommand = vi.fn().mockReturnValue(true)

    await expect(copyTextToClipboard('- Rice')).resolves.toBe(true)
    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(document.querySelector('textarea')).toBeNull()
  })

  it('reports failure when nothing can copy', async () => {
    vi.stubGlobal('navigator', {})
    document.execCommand = vi.fn(() => {
      throw new Error('unsupported')
    })

    await expect(copyTextToClipboard('- Rice')).resolves.toBe(false)
  })

  it('does nothing for empty text', async () => {
    const writeText = vi.fn()
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    await expect(copyTextToClipboard('')).resolves.toBe(false)
    expect(writeText).not.toHaveBeenCalled()
  })
})
