import { useId, useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'

const MAX_SUGGESTIONS = 8

/** Catalog items whose name starts with the query come first, then other matches. */
function matchCatalogItems(items, query, limit = MAX_SUGGESTIONS) {
  const lower = query.trim().toLowerCase()
  if (!lower) return []
  const startsWith = []
  const contains = []
  for (const item of items) {
    const name = (item.name || '').toLowerCase()
    if (name.startsWith(lower)) startsWith.push(item)
    else if (name.includes(lower)) contains.push(item)
  }
  return [...startsWith, ...contains].slice(0, limit)
}

/**
 * Type-to-search field for picking one catalog ingredient. A native <select>
 * with hundreds of options cannot be searched on phones, so the list is
 * filtered as the user types and an item is picked with a tap, or with the
 * arrow keys and Enter on a keyboard.
 */
function IngredientSearchInput({
  id,
  label,
  value,
  linked,
  items,
  disabled,
  className,
  onChange,
  onSelect,
}) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)

  const suggestions = useMemo(() => matchCatalogItems(items, value), [items, value])
  const showList = open && suggestions.length > 0
  const activeIndex = Math.min(highlighted, suggestions.length - 1)

  const choose = (item) => {
    onSelect(item)
    setOpen(false)
  }

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown' && suggestions.length > 0) {
      event.preventDefault()
      setOpen(true)
      setHighlighted((activeIndex + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp' && suggestions.length > 0) {
      event.preventDefault()
      setOpen(true)
      setHighlighted((activeIndex - 1 + suggestions.length) % suggestions.length)
    } else if (event.key === 'Enter') {
      // Enter picks a suggestion; it never submits the whole recipe form.
      event.preventDefault()
      if (showList) choose(suggestions[activeIndex])
    } else if (event.key === 'Escape' && showList) {
      event.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8b9086]"
      />
      <input
        id={id}
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder="Search ingredient"
        disabled={disabled}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          setHighlighted(0)
          setOpen(true)
        }}
        /* A picked ingredient does not reopen the list until the user types again. */
        onFocus={() => setOpen(!linked)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        className={`${className} pl-9 ${linked ? 'pr-8' : ''}`}
      />
      {linked && (
        <Check
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#36583b]"
        />
      )}
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute inset-x-0 top-full z-20 m-0 mt-1 max-h-64 list-none overflow-y-auto rounded-xl border border-[#d8dfd2] bg-white p-1 shadow-lg"
        >
          {suggestions.map((item, index) => (
            <li
              key={item.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              /* mousedown fires before the input's blur, so the choice is not lost. */
              onMouseDown={(event) => {
                event.preventDefault()
                choose(item)
              }}
              onMouseEnter={() => setHighlighted(index)}
              className={`cursor-pointer rounded-lg px-3 py-2.5 text-sm text-[#253b2d] ${
                index === activeIndex ? 'bg-[#eef3ea]' : ''
              }`}
            >
              {item.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default IngredientSearchInput
