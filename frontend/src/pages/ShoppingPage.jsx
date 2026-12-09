import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Check,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Trash2,
  Utensils,
  X,
} from 'lucide-react'
import { fetchCatalogItems, getItemImageUrl } from '../api/inventory.js'
import HouseholdBar from '../components/house/HouseholdBar.jsx'
import { useHouseholds } from '../hooks/useHouseholds'
import { api } from '../services/api'

const buttonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'
const primaryButtonClass = `${buttonClass} bg-[#36583b] text-white hover:bg-[#2b4930]`
const secondaryButtonClass = `${buttonClass} border border-[#dfe3d8] bg-white text-[#36583b] hover:bg-[#f4f6f1]`

function ItemFormDialog({ entry, items, onClose, onSave, saving }) {
  const [itemId, setItemId] = useState(entry ? String(entry.item_id) : '')
  const [quantity, setQuantity] = useState(
    entry?.quantity == null ? '' : String(entry.quantity),
  )
  const [quantityError, setQuantityError] = useState('')
  const [unit, setUnit] = useState(entry?.unit || '')
  const selectedItem = items.find((item) => String(item.id) === itemId)

  const submit = (event) => {
    event.preventDefault()
    const parsedQuantity = quantity.trim() === '' ? null : Number(quantity)
    if (parsedQuantity !== null && (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0)) {
      setQuantityError('Enter an amount greater than zero, or leave it blank.')
      return
    }
    onSave({
      item_id: Number(itemId),
      quantity: parsedQuantity,
      unit: unit.trim() || null,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#16231b]/45 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="shopping-item-dialog-title"
        onSubmit={submit}
        className="w-full max-w-md space-y-5 rounded-2xl bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="shopping-item-dialog-title"
              className="m-0 text-xl font-bold text-[#253b2d]"
            >
              {entry ? 'Edit shopping item' : 'Add an ingredient'}
            </h2>
            <p className="m-0 mt-1 text-sm text-[#747b70]">
              Set an amount if you know how much you need.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            disabled={saving}
            onClick={onClose}
            className="rounded-lg p-2 text-[#697065] hover:bg-[#f2f4ef]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <label className="block space-y-1.5 text-sm font-semibold text-[#3c483d]">
          Ingredient
          <select
            required
            value={itemId}
            onChange={(event) => {
              const nextItem = items.find((item) => String(item.id) === event.target.value)
              setItemId(event.target.value)
              if (!entry) setUnit(nextItem?.default_unit || '')
            }}
            disabled={Boolean(entry) || saving}
            className="h-11 w-full rounded-xl border border-[#dfe3d8] bg-white px-3 font-normal outline-none focus:border-[#638568] focus:ring-2 focus:ring-[#dce8da]"
          >
            <option value="" disabled>
              Choose an ingredient
            </option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1.5 text-sm font-semibold text-[#3c483d]">
            Amount
            <input
              type="number"
              step="any"
              inputMode="decimal"
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value)
                setQuantityError('')
              }}
              disabled={saving}
              placeholder="Optional"
              aria-invalid={Boolean(quantityError)}
              aria-describedby={quantityError ? 'shopping-quantity-error' : undefined}
              className="h-11 w-full rounded-xl border border-[#dfe3d8] px-3 font-normal outline-none focus:border-[#638568] focus:ring-2 focus:ring-[#dce8da]"
            />
            {quantityError && (
              <span id="shopping-quantity-error" className="block text-xs font-medium text-[#b42318]">
                {quantityError}
              </span>
            )}
          </label>
          <label className="block space-y-1.5 text-sm font-semibold text-[#3c483d]">
            Unit
            <input
              type="text"
              maxLength={20}
              value={unit}
              onChange={(event) => setUnit(event.target.value)}
              disabled={saving}
              placeholder={selectedItem?.default_unit || 'e.g. g, ml'}
              className="h-11 w-full rounded-xl border border-[#dfe3d8] px-3 font-normal outline-none focus:border-[#638568] focus:ring-2 focus:ring-[#dce8da]"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#edf0e9] pt-4">
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={saving}
            onClick={onClose}
          >
            Cancel
          </button>
          <button type="submit" className={primaryButtonClass} disabled={saving || !itemId}>
            {saving ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}
            {entry ? 'Save changes' : 'Add item'}
          </button>
        </div>
      </form>
    </div>
  )
}

function ClearListDialog({ onCancel, onConfirm, saving }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#16231b]/45 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onCancel()
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="clear-list-title"
        aria-describedby="clear-list-description"
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#fff1ed] text-[#a33d2c]">
          <Trash2 size={20} aria-hidden="true" />
        </div>
        <h2 id="clear-list-title" className="mb-1 mt-4 text-lg font-bold text-[#253b2d]">
          Clear shopping list?
        </h2>
        <p id="clear-list-description" className="m-0 text-sm leading-6 text-[#697065]">
          This will remove the saved list and all its items for this household. This action cannot
          be undone.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`${buttonClass} bg-[#a33d2c] text-white hover:bg-[#873225]`}
            disabled={saving}
            onClick={onConfirm}
          >
            {saving ? (
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 size={16} aria-hidden="true" />
            )}
            Clear list
          </button>
        </div>
      </div>
    </div>
  )
}

function ShoppingPage() {
  const {
    households,
    activeHousehold,
    loading: householdsLoading,
    error: householdsError,
    reload: reloadHouseholds,
    selectHousehold,
    updateHousehold,
    removeHousehold,
  } = useHouseholds()
  const activeHouseholdId = activeHousehold?.id ?? null
  const [shoppingList, setShoppingList] = useState(null)
  const [loadedHouseholdId, setLoadedHouseholdId] = useState(null)
  const [catalogItems, setCatalogItems] = useState([])
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [shoppingListLoadError, setShoppingListLoadError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dialogEntry, setDialogEntry] = useState(undefined)
  const [clearConfirmationOpen, setClearConfirmationOpen] = useState(false)
  const [failedImages, setFailedImages] = useState(() => new Set())

  const loadShoppingList = useCallback(async (householdId) => {
    if (householdId === null) return
    try {
      const data = await api.getShoppingList(householdId)
      setShoppingList(data)
      setShoppingListLoadError('')
      setError('')
    } catch (err) {
      const message = err.message || 'Could not load the shopping list'
      setShoppingListLoadError(message)
      setError(message)
    } finally {
      setLoadedHouseholdId(householdId)
    }
  }, [])

  useEffect(() => {
    if (activeHouseholdId === null) return undefined
    let active = true
    api
      .getShoppingList(activeHouseholdId)
      .then((data) => {
        if (!active) return
        setShoppingList(data)
        setShoppingListLoadError('')
        setError('')
      })
      .catch((err) => {
        if (active) {
          const message = err.message || 'Could not load the shopping list'
          setShoppingListLoadError(message)
          setError(message)
        }
      })
      .finally(() => {
        if (active) setLoadedHouseholdId(activeHouseholdId)
      })
    return () => {
      active = false
    }
  }, [activeHouseholdId])

  useEffect(() => {
    let active = true
    fetchCatalogItems({ item_type: 'ingredient', limit: 500 })
      .then((items) => {
        if (active) {
          setCatalogItems(Array.isArray(items) ? items : [])
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load ingredients')
      })
      .finally(() => {
        if (active) setCatalogLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const entries = useMemo(() => shoppingList?.entries ?? [], [shoppingList])
  const sortedEntries = useMemo(
    () =>
      [...entries].sort(
        (a, b) =>
          Number(a.is_bought) - Number(b.is_bought) ||
          a.item.name.localeCompare(b.item.name),
      ),
    [entries],
  )
  const listIsCurrent =
    activeHouseholdId !== null && loadedHouseholdId === activeHouseholdId
  const pageLoading = householdsLoading || (activeHouseholdId !== null && !listIsCurrent)

  const handleGenerate = async () => {
    if (activeHouseholdId === null) return
    setBusy(true)
    setError('')
    try {
      setShoppingList(await api.generateShoppingList(activeHouseholdId))
    } catch (err) {
      setError(err.message || 'Could not generate the shopping list')
    } finally {
      setBusy(false)
    }
  }

  const handleSaveEntry = async (payload) => {
    if (activeHouseholdId === null) return
    setBusy(true)
    setError('')
    try {
      const next = dialogEntry
        ? await api.updateShoppingListEntry(activeHouseholdId, dialogEntry.id, {
            quantity: payload.quantity,
            unit: payload.unit,
          })
        : await api.addShoppingListEntry(activeHouseholdId, payload)
      setShoppingList(next)
      setDialogEntry(undefined)
    } catch (err) {
      setError(err.message || 'Could not save the shopping-list item')
    } finally {
      setBusy(false)
    }
  }

  const handleBoughtChange = async (entry, isBought) => {
    if (activeHouseholdId === null) return
    setBusy(true)
    setError('')
    try {
      setShoppingList(
        await api.updateShoppingListEntry(activeHouseholdId, entry.id, {
          is_bought: isBought,
        }),
      )
    } catch (err) {
      setError(err.message || 'Could not update the shopping-list item')
    } finally {
      setBusy(false)
    }
  }

  const handleRemoveEntry = async (entry) => {
    if (activeHouseholdId === null) return
    setBusy(true)
    setError('')
    try {
      await api.removeShoppingListEntry(activeHouseholdId, entry.id)
      setShoppingList((current) => {
        if (!current) return current
        const remaining = current.entries.filter((item) => item.id !== entry.id)
        return remaining.length > 0 ? { ...current, entries: remaining } : null
      })
    } catch (err) {
      setError(err.message || 'Could not remove the shopping-list item')
    } finally {
      setBusy(false)
    }
  }

  const handleClearList = async () => {
    if (activeHouseholdId === null) return
    setBusy(true)
    setError('')
    try {
      await api.clearShoppingList(activeHouseholdId)
      setShoppingList(null)
      setClearConfirmationOpen(false)
    } catch (err) {
      setError(err.message || 'Could not clear the shopping list')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="w-full space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="m-0 text-[clamp(32px,5vw,48px)] font-bold tracking-[-1.5px] text-[#253b2d]">
            Shopping
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeHousehold && (
            <HouseholdBar
              households={households}
              activeHousehold={activeHousehold}
              onSelect={selectHousehold}
              onUpdated={updateHousehold}
              onDeleted={removeHousehold}
              onMembersChanged={reloadHouseholds}
              disabled={busy}
            />
          )}
        </div>
      </div>

      {(householdsError || error) && (
        <div
          role="alert"
          className="rounded-2xl border border-[#f5c2c0] bg-[#fdf2f2] px-4 py-3 text-sm font-medium text-[#b42318]"
        >
          {error || householdsError}
        </div>
      )}

      {pageLoading ? (
        <div
          role="status"
          className="rounded-2xl border border-[#e6ebe1] bg-white py-14 text-center text-sm text-[#697065]"
        >
          Loading shopping list...
        </div>
      ) : !activeHousehold && householdsError ? (
        <div className="rounded-3xl border border-[#e6ebe1] bg-white px-6 py-12 text-center">
          <p className="mb-4 text-sm text-[#697065]">Your households could not be loaded.</p>
          <button type="button" className={secondaryButtonClass} onClick={reloadHouseholds}>
            Try again
          </button>
        </div>
      ) : !activeHousehold ? (
        <div className="rounded-3xl border border-dashed border-[#d7dfd1] bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f1f5ed] text-[#36583b]">
            <ShoppingBasket size={26} aria-hidden="true" />
          </div>
          <h2 className="mb-1 mt-4 text-xl font-bold text-[#253b2d]">Choose a household first</h2>
          <p className="mx-auto mb-5 max-w-md text-sm text-[#697065]">
            Shopping lists are shared with household members. Create or join a household to get
            started.
          </p>
          <Link to="/household" className={primaryButtonClass}>
            <Plus size={16} aria-hidden="true" />
            Create or join a household
          </Link>
        </div>
      ) : shoppingListLoadError ? (
        <div className="rounded-3xl border border-[#e6ebe1] bg-white px-6 py-12 text-center">
          <p className="mb-4 text-sm text-[#697065]">
            The saved list was not loaded. Your existing list has not been changed.
          </p>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => loadShoppingList(activeHouseholdId)}
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-3xl border border-[#e6ebe1] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#edf0e9] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <h2 className="m-0 text-lg font-bold text-[#253b2d]">
                  {activeHousehold.name}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={busy || catalogLoading || catalogItems.length === 0}
                  onClick={() => setDialogEntry(null)}
                >
                  <Plus size={16} aria-hidden="true" />
                  Add item
                </button>
                <button
                  type="button"
                  className={primaryButtonClass}
                  disabled={busy}
                  onClick={handleGenerate}
                >
                  {busy ? (
                    <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw size={16} aria-hidden="true" />
                  )}
                  {shoppingList ? 'Regenerate' : 'Generate list'}
                </button>
                {shoppingList && (
                  <button
                    type="button"
                    className={`${secondaryButtonClass} !text-[#a33d2c]`}
                    disabled={busy}
                    onClick={() => setClearConfirmationOpen(true)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {entries.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f6f7f3] text-[#778071]">
                  <ShoppingBasket size={25} aria-hidden="true" />
                </div>
                <h3 className="mb-1 mt-4 text-lg font-bold text-[#253b2d]">Nothing to buy yet</h3>
              </div>
            ) : (
              <ul className="m-0 list-none divide-y divide-[#edf0e9] p-0" aria-live="polite">
                {sortedEntries.map((entry) => {
                  const imageUrl = failedImages.has(entry.item_id)
                    ? null
                    : getItemImageUrl(entry.item, 'small')
                  return (
                    <li
                      key={entry.id}
                      className={`flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-6 ${
                        entry.is_bought ? 'bg-[#fafbf9]' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={entry.is_bought}
                        disabled={busy}
                        onChange={(event) => handleBoughtChange(entry, event.target.checked)}
                        aria-label={`Mark ${entry.item.name} as bought`}
                        className="h-5 w-5 shrink-0 accent-[#36583b]"
                      />
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#eef1ea] bg-[#f7f9f4]">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={entry.item.name}
                            onError={() =>
                              setFailedImages((current) => new Set(current).add(entry.item_id))
                            }
                            className="h-9 w-9 object-contain"
                            loading="lazy"
                          />
                        ) : (
                          <Utensils className="h-5 w-5 text-[#5f7a61]" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`m-0 truncate text-sm font-semibold ${
                            entry.is_bought ? 'text-[#8b9287] line-through' : 'text-[#253b2d]'
                          }`}
                        >
                          {entry.item.name}
                        </p>
                        <p className="m-0 mt-0.5 text-xs text-[#81867c]">
                          {entry.quantity == null
                            ? 'Amount not set'
                            : `${entry.quantity} ${entry.unit || ''}`.trim()}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDialogEntry(entry)}
                        aria-label={`Edit ${entry.item.name}`}
                        className="rounded-lg p-2 text-[#687466] transition hover:bg-[#f1f4ed] hover:text-[#36583b] disabled:opacity-50"
                      >
                        <Pencil size={17} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRemoveEntry(entry)}
                        aria-label={`Remove ${entry.item.name}`}
                        className="rounded-lg p-2 text-[#9b5b4f] transition hover:bg-[#fff1ed] hover:text-[#a33d2c] disabled:opacity-50"
                      >
                        <Trash2 size={17} aria-hidden="true" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {dialogEntry !== undefined && (
        <ItemFormDialog
          entry={dialogEntry}
          items={catalogItems.filter(
            (item) =>
              !entries.some((entry) => entry.item_id === item.id) ||
              item.id === dialogEntry?.item_id,
          )}
          onClose={() => setDialogEntry(undefined)}
          onSave={handleSaveEntry}
          saving={busy}
        />
      )}
      {clearConfirmationOpen && (
        <ClearListDialog
          onCancel={() => setClearConfirmationOpen(false)}
          onConfirm={handleClearList}
          saving={busy}
        />
      )}
    </section>
  )
}

export default ShoppingPage
