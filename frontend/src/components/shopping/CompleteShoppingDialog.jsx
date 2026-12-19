import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, LoaderCircle, PackagePlus, Utensils, X } from 'lucide-react'
import {
  COMMON_UNITS,
  STORAGE_LOCATIONS,
  fetchInventoryEntries,
  getItemImageUrl,
} from '../../api/inventory.js'

const buttonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'
const primaryButtonClass = `${buttonClass} bg-[#36583b] text-white hover:bg-[#2b4930]`
const secondaryButtonClass = `${buttonClass} border border-[#dfe3d8] bg-white text-[#36583b] hover:bg-[#f4f6f1]`
const inputClass =
  'h-9 w-full rounded-lg border border-[#d8dfd2] bg-[#fafbf8] px-2.5 text-xs text-[#253b2d] outline-none focus:border-[#36583b] focus:bg-white disabled:opacity-50'

function formatInventoryStatus(invEntry) {
  if (!invEntry || !invEntry.is_available) return 'Not in stock'
  if (invEntry.quantity != null) {
    return `Current: ${invEntry.quantity} ${invEntry.unit || ''}`.trim()
  }
  return 'In stock'
}

function CompleteShoppingDialog({
  householdId,
  boughtEntries,
  unboughtCount,
  onCancel,
  onConfirm,
  saving,
  error,
}) {
  const [syncToInventory, setSyncToInventory] = useState(true)
  const [keepUnbought, setKeepUnbought] = useState(true)
  const [inventoryByItemId, setInventoryByItemId] = useState(() => new Map())
  const [failedImages, setFailedImages] = useState(() => new Set())
  const [validationError, setValidationError] = useState('')
  const [rows, setRows] = useState(() =>
    boughtEntries.map((entry) => ({
      entryId: entry.id,
      itemId: entry.item_id,
      item: entry.item,
      addToInventory: true,
      quantity: entry.quantity == null ? '' : String(entry.quantity),
      unit: entry.unit || entry.item?.default_unit || '',
      location: '',
    })),
  )

  useEffect(() => {
    let active = true
    if (householdId == null) return undefined
    fetchInventoryEntries({ household_id: householdId })
      .then((entries) => {
        if (!active || !Array.isArray(entries)) return
        const map = new Map(entries.map((e) => [e.item_id, e]))
        setInventoryByItemId(map)
        setRows((prev) =>
          prev.map((row) => {
            const existing = map.get(row.itemId)
            if (!existing) return row
            return {
              ...row,
              unit: row.unit || existing.unit || row.item?.default_unit || '',
              location: row.location || existing.location || '',
            }
          }),
        )
      })
      .catch(() => {
        // Non-blocking: inventory hints are optional enhancements.
      })
    return () => {
      active = false
    }
  }, [householdId])

  const selectedSyncCount = useMemo(
    () => (syncToInventory ? rows.filter((row) => row.addToInventory).length : 0),
    [rows, syncToInventory],
  )

  const updateRow = (entryId, patch) => {
    setValidationError('')
    setRows((prev) =>
      prev.map((row) => (row.entryId === entryId ? { ...row, ...patch } : row)),
    )
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    setValidationError('')

    if (syncToInventory) {
      for (const row of rows) {
        if (!row.addToInventory) continue
        if (row.quantity.trim() !== '') {
          const parsed = Number(row.quantity)
          if (!Number.isFinite(parsed) || parsed <= 0) {
            setValidationError(`Enter an amount greater than 0 for "${row.item.name}", or leave it blank.`)
            return
          }
          if (!row.unit.trim()) {
            setValidationError(`Choose a unit for "${row.item.name}".`)
            return
          }
        }
      }
    }

    onConfirm({
      sync_to_inventory: syncToInventory && selectedSyncCount > 0,
      keep_unbought: unboughtCount > 0 ? keepUnbought : false,
      items: rows.map((row) => {
        const hasQty = row.quantity.trim() !== ''
        return {
          entry_id: row.entryId,
          add_to_inventory: syncToInventory && row.addToInventory,
          quantity: hasQty ? Number(row.quantity) : null,
          unit: hasQty ? row.unit.trim() || null : null,
          location: row.location || null,
        }
      }),
    })
  }

  const displayedError = validationError || error

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#16231b]/45 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onCancel()
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="complete-shopping-title"
        onSubmit={handleSubmit}
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#edf0e9] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eef4ea] text-[#36583b]">
              <CheckCircle2 size={20} aria-hidden="true" />
            </div>
            <div>
              <h2 id="complete-shopping-title" className="m-0 text-lg font-bold text-[#253b2d]">
                Complete shopping trip
              </h2>
              <p className="m-0 mt-0.5 text-xs text-[#697065]">
                {boughtEntries.length} bought item{boughtEntries.length === 1 ? '' : 's'} will be
                saved to your past trips.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            disabled={saving}
            onClick={onCancel}
            className="rounded-lg p-1.5 text-[#697065] hover:bg-[#f2f4ef] disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {displayedError && (
            <div
              role="alert"
              className="rounded-xl border border-[#f5c2c0] bg-[#fdf2f2] px-3.5 py-2.5 text-xs font-medium text-[#b42318]"
            >
              {displayedError}
            </div>
          )}

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#dce4d7] bg-[#f8faf6] p-3.5">
            <input
              type="checkbox"
              checked={syncToInventory}
              disabled={saving}
              onChange={(event) => {
                setSyncToInventory(event.target.checked)
                setValidationError('')
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#36583b]"
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-[#253b2d]">
                <PackagePlus size={15} className="text-[#36583b]" aria-hidden="true" />
                Add bought items to household inventory
              </span>
              <span className="mt-0.5 block text-xs text-[#697065]">
                Leave amount blank to mark items as in stock, or optionally enter quantities.
              </span>
            </span>
          </label>

          {syncToInventory && (
            <ul className="m-0 list-none space-y-2.5 p-0">
              {rows.map((row) => {
                const invEntry = inventoryByItemId.get(row.itemId)
                const imageUrl = failedImages.has(row.itemId)
                  ? null
                  : getItemImageUrl(row.item, 'small')
                return (
                  <li
                    key={row.entryId}
                    className={`rounded-xl border p-3 transition ${
                      row.addToInventory
                        ? 'border-[#e4eae0] bg-white'
                        : 'border-[#eef1ea] bg-[#fafbf9] opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={row.addToInventory}
                        disabled={saving}
                        onChange={(event) =>
                          updateRow(row.entryId, { addToInventory: event.target.checked })
                        }
                        aria-label={`Include ${row.item.name} in inventory`}
                        className="h-4 w-4 shrink-0 accent-[#36583b]"
                      />
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#eef1ea] bg-[#f7f9f4]">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt=""
                            onError={() => setFailedImages((prev) => new Set(prev).add(row.itemId))}
                            className="h-6 w-6 object-contain"
                            loading="lazy"
                          />
                        ) : (
                          <Utensils size={14} className="text-[#5f7a61]" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="m-0 truncate text-sm font-semibold text-[#253b2d]">
                          {row.item.name}
                        </p>
                        <p className="m-0 text-[11px] text-[#7c8478]">
                          {formatInventoryStatus(invEntry)}
                        </p>
                      </div>
                    </div>

                    {row.addToInventory && (
                      <div className="mt-2.5 grid grid-cols-3 gap-2 pl-6">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          inputMode="decimal"
                          value={row.quantity}
                          disabled={saving}
                          onChange={(event) =>
                            updateRow(row.entryId, { quantity: event.target.value })
                          }
                          placeholder="Amount (opt.)"
                          aria-label={`Amount for ${row.item.name}`}
                          className={inputClass}
                        />
                        <select
                          value={row.unit}
                          disabled={saving || row.quantity.trim() === ''}
                          onChange={(event) =>
                            updateRow(row.entryId, { unit: event.target.value })
                          }
                          aria-label={`Unit for ${row.item.name}`}
                          className={inputClass}
                        >
                          <option value="">Unit</option>
                          {COMMON_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                        <select
                          value={row.location}
                          disabled={saving}
                          onChange={(event) =>
                            updateRow(row.entryId, { location: event.target.value })
                          }
                          aria-label={`Location for ${row.item.name}`}
                          className={inputClass}
                        >
                          <option value="">Location</option>
                          {STORAGE_LOCATIONS.map((loc) => (
                            <option key={loc.value} value={loc.value}>
                              {loc.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {unboughtCount > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#e6ebe1] bg-white px-3.5 py-3 text-sm text-[#253b2d]">
              <input
                type="checkbox"
                checked={keepUnbought}
                disabled={saving}
                onChange={(event) => setKeepUnbought(event.target.checked)}
                className="h-4 w-4 shrink-0 accent-[#36583b]"
              />
              <span>
                Keep {unboughtCount} remaining unbought item{unboughtCount === 1 ? '' : 's'} on my
                active list
              </span>
            </label>
          )}
        </div>

        <footer className="flex flex-wrap justify-end gap-2 border-t border-[#edf0e9] px-5 py-4 sm:px-6">
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button type="submit" className={primaryButtonClass} disabled={saving}>
            {saving ? (
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={16} aria-hidden="true" />
            )}
            {selectedSyncCount > 0
              ? `Complete & add ${selectedSyncCount} to inventory`
              : 'Complete trip'}
          </button>
        </footer>
      </form>
    </div>
  )
}

export default CompleteShoppingDialog
