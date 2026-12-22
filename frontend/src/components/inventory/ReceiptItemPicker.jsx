import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { INGREDIENT_CATEGORIES } from '../../api/inventory.js'

const MAX_SUGGESTIONS = 8

/**
 * Search box that links one receipt line to a catalog ingredient.
 *
 * Typing shows matching catalog items ("ba" → Banana); when nothing fits, the user can
 * name the line as a new ingredient instead. `nameKey` makes "bananas" count as an
 * exact match for "Banana", so a duplicate is never offered as a new item.
 */
function ReceiptItemPicker({
  label,
  value,
  items,
  nameKey,
  disabled,
  fieldClass,
  onTextChange,
  onSelect,
  onCreate,
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [category, setCategory] = useState('VEGETABLE')
  const containerRef = useRef(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return undefined
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  const trimmed = value.trim()
  const lower = trimmed.toLowerCase()
  const key = nameKey(trimmed)

  // Names starting with the text come first, then names containing it.
  const suggestions = useMemo(() => {
    if (!lower) return []
    const startsWith = []
    const contains = []
    for (const item of items) {
      const name = item.name.toLowerCase()
      if (name.startsWith(lower) || nameKey(item.name).startsWith(key)) startsWith.push(item)
      else if (name.includes(lower)) contains.push(item)
    }
    return [...startsWith, ...contains].slice(0, MAX_SUGGESTIONS)
  }, [items, lower, key, nameKey])

  const exactMatch = Boolean(key) && items.some((item) => nameKey(item.name) === key)
  const canCreate = trimmed.length >= 2 && !exactMatch
  const showList = open && !disabled && Boolean(trimmed)

  const choose = (item) => {
    onSelect(item)
    setOpen(false)
  }

  const create = () => {
    onCreate(trimmed, category)
    setOpen(false)
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setOpen(false)
    } else if (event.key === 'ArrowDown' && suggestions.length) {
      event.preventDefault()
      setOpen(true)
      setActive((i) => (i + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp' && suggestions.length) {
      event.preventDefault()
      setActive((i) => (i - 1 + suggestions.length) % suggestions.length)
    } else if (event.key === 'Enter' && showList) {
      event.preventDefault()
      if (suggestions[active]) choose(suggestions[active])
    }
  }

  return (
    <div ref={containerRef}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8c9187]" />
        <input
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          className={`${fieldClass} pl-8`}
          placeholder="Search the catalog…"
          aria-label={label}
          value={value}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            onTextChange(event.target.value)
            setActive(0)
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
        />
      </div>

      {showList && (
        <div
          id={listId}
          className="mt-1 max-h-64 overflow-y-auto rounded-xl border border-[#dfe5d9] bg-white p-1 shadow-md"
        >
          {suggestions.length > 0 && (
            <ul role="listbox" aria-label={`Catalog matches for ${label}`} className="m-0 list-none p-0">
              {suggestions.map((item, index) => (
                <li
                  key={item.id}
                  role="option"
                  aria-selected={index === active}
                  // mousedown + preventDefault keeps focus in the input while choosing
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(item)}
                  onMouseEnter={() => setActive(index)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-sm text-[#253b2d] ${
                    index === active ? 'bg-[#eef3ea]' : ''
                  }`}
                >
                  {item.name}
                </li>
              ))}
            </ul>
          )}

          {suggestions.length === 0 && !canCreate && (
            <p className="m-0 px-2.5 py-1.5 text-xs text-[#788276]">Keep typing to search…</p>
          )}

          {canCreate && (
            <div className="mt-1 flex flex-col gap-2 rounded-lg border border-dashed border-[#cfd8c8] bg-[#f8faf6] p-2 text-xs text-[#4f5d50] sm:flex-row sm:items-center">
              <span className="min-w-0 flex-1">
                {suggestions.length === 0 ? 'Not in the catalog. ' : 'None of these? '}
                Add <strong>&quot;{trimmed}&quot;</strong> as a new item in
              </span>
              <select
                aria-label={`New item category for ${label}`}
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="rounded-lg border border-[#d4ddd0] bg-white px-2 py-1 text-xs text-[#253b2d]"
              >
                {/* Receipts only add groceries, so a new item goes in an ingredient category. */}
                {INGREDIENT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={create}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#36583b] px-2.5 py-1 font-semibold text-white hover:bg-[#2a462e]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add as new item
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default ReceiptItemPicker
