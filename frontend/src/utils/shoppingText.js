/**
 * Format shopping list entries (or archived trip items) as clean line-by-line plain text
 * ready to paste into WhatsApp, Messages, or notes.
 */
export function formatShoppingListForCopy(items) {
  if (!Array.isArray(items) || items.length === 0) return ''

  return items
    .map((entry) => {
      const name = entry?.item?.name || entry?.item_name || ''
      if (!name) return ''
      if (entry?.quantity != null) {
        const amount = `${entry.quantity} ${entry.unit || ''}`.trim()
        return `- ${name} (${amount})`
      }
      return `- ${name}`
    })
    .filter(Boolean)
    .join('\n')
}

/**
 * Copy text to the user's clipboard with a textarea fallback for non-HTTPS local dev.
 */
export async function copyTextToClipboard(text) {
  if (!text) return false

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to execCommand fallback below.
    }
  }

  if (typeof document === 'undefined') return false
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}
