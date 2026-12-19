import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, LoaderCircle, Plus, Search, Utensils, X } from 'lucide-react'
import { createCatalogItem, getItemImageUrl } from '../../api/inventory.js'

const MAX_SUGGESTIONS = 12

function QuickAddBar({
  catalogItems,
  catalogLoading,
  existingItemIds,
  onAddItem,
  onCatalogItemCreated,
  disabled,
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [addingId, setAddingId] = useState(null)
  const [creating, setCreating] = useState(false)
  const [localError, setLocalError] = useState('')
  const [failedImages, setFailedImages] = useState(() => new Set())
  const containerRef = useRef(null)

  useEffect(() => {
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const trimmed = query.trim()
  const lower = trimmed.toLowerCase()

  const suggestions = useMemo(() => {
    if (!lower) return []
    const startsWith = []
    const contains = []
    for (const item of catalogItems) {
      const nameLower = (item.name || '').toLowerCase()
      if (nameLower.startsWith(lower)) {
        startsWith.push(item)
      } else if (nameLower.includes(lower)) {
        contains.push(item)
      }
    }
    return [...startsWith, ...contains].slice(0, MAX_SUGGESTIONS)
  }, [catalogItems, lower])

  const exactMatch = useMemo(
    () => catalogItems.find((item) => (item.name || '').trim().toLowerCase() === lower) ?? null,
    [catalogItems, lower],
  )

  const handleSelect = async (item) => {
    if (existingItemIds.has(item.id) || addingId !== null || creating) return
    setAddingId(item.id)
    setLocalError('')
    try {
      await onAddItem(item.id)
      setQuery('')
      setOpen(false)
    } catch (err) {
      setLocalError(err.message || 'Could not add item')
    } finally {
      setAddingId(null)
    }
  }

  const handleCreateAndAdd = async () => {
    if (!trimmed || creating || addingId !== null) return
    setCreating(true)
    setLocalError('')
    try {
      const created = await createCatalogItem({
        name: trimmed,
        item_type: 'ingredient',
        category: 'VEGETABLE',
        subcategory: 'FRUITING_VEGETABLES',
        default_unit: 'piece',
      })
      onCatalogItemCreated?.(created)
      await onAddItem(created.id)
      setQuery('')
      setOpen(false)
    } catch (err) {
      setLocalError(err.message || 'Could not create ingredient')
    } finally {
      setCreating(false)
    }
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const firstAvailable = suggestions.find((item) => !existingItemIds.has(item.id))
      if (firstAvailable) {
        handleSelect(firstAvailable)
      } else if (trimmed && !exactMatch) {
        handleCreateAndAdd()
      }
    }
  }

  const showDropdown = open && Boolean(trimmed)

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search
          size={17}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#788276]"
        />
        <input
          type="text"
          value={query}
          disabled={disabled || catalogLoading}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value)
            setLocalError('')
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          aria-label="Add an ingredient"
          placeholder={catalogLoading ? 'Loading ingredients...' : 'Add an ingredient...'}
          className="h-11 w-full rounded-xl border border-[#dce2d6] bg-[#fafbf8] pr-10 pl-10 text-sm text-[#253b2d] placeholder:text-[#868e82] outline-none transition focus:border-[#5b7e5f] focus:bg-white focus:ring-2 focus:ring-[#dce8da] disabled:opacity-60"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear ingredient search"
            onClick={() => {
              setQuery('')
              setLocalError('')
            }}
            className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#788276] hover:bg-[#edf1e8]"
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {localError && (
        <p role="alert" className="m-0 mt-1.5 text-xs font-medium text-[#b42318]">
          {localError}
        </p>
      )}

      {showDropdown && (
        <div
          role="listbox"
          aria-label="Ingredient suggestions"
          className="absolute right-0 left-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-[#dfe5d9] bg-white p-1.5 shadow-lg"
        >
          {suggestions.map((item) => {
            const alreadyOnList = existingItemIds.has(item.id)
            const isAdding = addingId === item.id
            const imageUrl = failedImages.has(item.id) ? null : getItemImageUrl(item, 'small')

            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={alreadyOnList}
                disabled={alreadyOnList || addingId !== null || creating}
                onClick={() => handleSelect(item)}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[#f4f7f1] disabled:cursor-default disabled:opacity-65"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#eef1ea] bg-[#f7f9f4]">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt=""
                      onError={() => setFailedImages((prev) => new Set(prev).add(item.id))}
                      className="h-6 w-6 object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <Utensils size={14} className="text-[#5f7a61]" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-[#253b2d]">
                  {item.name}
                </span>
                {alreadyOnList ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ea] px-2.5 py-0.5 text-xs font-semibold text-[#48664b]">
                    <Check size={12} aria-hidden="true" />
                    On list
                  </span>
                ) : isAdding ? (
                  <LoaderCircle size={15} className="animate-spin text-[#36583b]" aria-hidden="true" />
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#edf3ea] px-2 py-1 text-xs font-semibold text-[#36583b]">
                    <Plus size={13} aria-hidden="true" />
                    Add
                  </span>
                )}
              </button>
            )
          })}

          {!exactMatch && trimmed.length >= 2 && (
            <button
              type="button"
              disabled={creating || addingId !== null}
              onClick={handleCreateAndAdd}
              className="mt-1 flex w-full items-center gap-2.5 rounded-xl border border-dashed border-[#cfd9c8] bg-[#fafcf8] px-3 py-2.5 text-left text-sm font-semibold text-[#36583b] transition hover:bg-[#eff4eb] disabled:opacity-60"
            >
              {creating ? (
                <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <Plus size={16} aria-hidden="true" />
              )}
              <span>Create &amp; add &quot;{trimmed}&quot;</span>
            </button>
          )}

          {suggestions.length === 0 && trimmed.length < 2 && (
            <p className="m-0 px-3 py-2.5 text-xs text-[#788276]">
              Keep typing to search ingredients...
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default QuickAddBar
