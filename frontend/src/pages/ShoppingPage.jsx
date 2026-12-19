import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  History,
  LoaderCircle,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react'
import { getItemImageUrl } from '../api/inventory.js'
import ClearListDialog from '../components/shopping/ClearListDialog.jsx'
import CompleteShoppingDialog from '../components/shopping/CompleteShoppingDialog.jsx'
import QuickAddBar from '../components/shopping/QuickAddBar.jsx'
import ShoppingHistoryView from '../components/shopping/ShoppingHistoryView.jsx'
import { useActiveHousehold } from '../context/HouseHoldContext.js'
import { useCatalogItems } from '../hooks/useCatalogItems.js'
import { api } from '../services/api'
import { copyTextToClipboard, formatShoppingListForCopy } from '../utils/shoppingText.js'

const buttonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'
const primaryButtonClass = `${buttonClass} bg-[#36583b] text-white hover:bg-[#2b4930]`
const secondaryButtonClass = `${buttonClass} border border-[#dfe3d8] bg-white text-[#36583b] hover:bg-[#f4f6f1]`

function ShoppingItemRow({ entry, imageUrl, onImageError, onToggleBought, onRemove, removing }) {
  return (
    <li
      className={`flex items-center gap-3 px-4 py-3.5 transition-colors sm:gap-4 sm:px-6 ${
        entry.is_bought ? 'bg-[#fafbf9]' : 'hover:bg-[#fcfdfb]'
      }`}
    >
      <input
        type="checkbox"
        checked={entry.is_bought}
        disabled={removing}
        onChange={(event) => onToggleBought(entry, event.target.checked)}
        aria-label={`Mark ${entry.item.name} as bought`}
        className="h-5 w-5 shrink-0 cursor-pointer accent-[#36583b]"
      />
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#eef1ea] bg-[#f7f9f4]">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={entry.item.name}
            onError={onImageError}
            className="h-8 w-8 object-contain"
            loading="lazy"
          />
        ) : (
          <Utensils className="h-4 w-4 text-[#5f7a61]" aria-hidden="true" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <p
          className={`m-0 truncate text-sm font-semibold ${
            entry.is_bought ? 'text-[#8b9287] line-through' : 'text-[#253b2d]'
          }`}
        >
          {entry.item.name}
        </p>
        {!entry.is_manual && !entry.is_bought && (
          <span className="shrink-0 rounded-full bg-[#fef4e5] px-2 py-0.5 text-[11px] font-semibold text-[#9a5b13]">
            Low stock
          </span>
        )}
      </div>
      <button
        type="button"
        disabled={removing}
        onClick={() => onRemove(entry)}
        aria-label={`Remove ${entry.item.name}`}
        className="rounded-lg p-2 text-[#9b5b4f] transition hover:bg-[#fff1ed] hover:text-[#a33d2c] disabled:opacity-50"
      >
        {removing ? (
          <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 size={17} aria-hidden="true" />
        )}
      </button>
    </li>
  )
}

function ShoppingPage() {
  const {
    activeHousehold,
    reload: reloadHouseholds,
    loading: householdsLoading,
    error: householdsError,
  } = useActiveHousehold()

  const activeHouseholdId = activeHousehold?.id ?? null
  const {
    items: allCatalogItems,
    setItems: setAllCatalogItems,
    loading: catalogLoading,
  } = useCatalogItems()

  const catalogIngredients = useMemo(
    () => allCatalogItems.filter((item) => item.item_type === 'ingredient'),
    [allCatalogItems],
  )

  const [activeTab, setActiveTab] = useState('list')
  const [shoppingList, setShoppingList] = useState(null)
  const [loadedHouseholdId, setLoadedHouseholdId] = useState(null)
  const [shoppingListLoadError, setShoppingListLoadError] = useState('')
  const [historyTrips, setHistoryTrips] = useState([])
  const [historyLoadedHouseholdId, setHistoryLoadedHouseholdId] = useState(null)
  const [historyError, setHistoryError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [completeError, setCompleteError] = useState('')
  const [removingIds, setRemovingIds] = useState(() => new Set())
  const [busyTripId, setBusyTripId] = useState(null)
  const [clearConfirmationOpen, setClearConfirmationOpen] = useState(false)
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false)
  const [copied, setCopied] = useState(false)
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

  const loadHistory = useCallback(async (householdId) => {
    if (householdId === null) return
    try {
      const data = await api.listShoppingHistory(householdId)
      setHistoryTrips(Array.isArray(data) ? data : [])
      setHistoryError('')
    } catch (err) {
      setHistoryError(err.message || 'Could not load past shopping trips')
    } finally {
      setHistoryLoadedHouseholdId(householdId)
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
        setNotice(null)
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

    api
      .listShoppingHistory(activeHouseholdId)
      .then((data) => {
        if (!active) return
        setHistoryTrips(Array.isArray(data) ? data : [])
        setHistoryError('')
      })
      .catch((err) => {
        if (active) setHistoryError(err.message || 'Could not load past shopping trips')
      })
      .finally(() => {
        if (active) setHistoryLoadedHouseholdId(activeHouseholdId)
      })

    return () => {
      active = false
    }
  }, [activeHouseholdId])

  const entries = useMemo(() => shoppingList?.entries ?? [], [shoppingList])
  const existingItemIds = useMemo(() => new Set(entries.map((entry) => entry.item_id)), [entries])

  const { unboughtEntries, boughtEntries } = useMemo(() => {
    const unbought = []
    const bought = []
    for (const entry of entries) {
      if (entry.is_bought) bought.push(entry)
      else unbought.push(entry)
    }
    unbought.sort((a, b) => a.item.name.localeCompare(b.item.name))
    bought.sort((a, b) => a.item.name.localeCompare(b.item.name))
    return { unboughtEntries: unbought, boughtEntries: bought }
  }, [entries])

  const totalCount = entries.length
  const boughtCount = boughtEntries.length
  const unboughtCount = unboughtEntries.length
  const allBought = totalCount > 0 && boughtCount === totalCount
  const progressPercent = totalCount > 0 ? Math.round((boughtCount / totalCount) * 100) : 0

  const listIsCurrent =
    activeHouseholdId !== null && loadedHouseholdId === activeHouseholdId
  const historyLoading =
    activeHouseholdId !== null && historyLoadedHouseholdId !== activeHouseholdId
  const pageLoading = householdsLoading || (activeHouseholdId !== null && !listIsCurrent)

  const handleGenerate = async () => {
    if (activeHouseholdId === null) return
    setGenerating(true)
    setError('')
    setNotice(null)
    const beforeIds = new Set(entries.map((entry) => entry.item_id))
    const hadManual = entries.some((entry) => entry.is_manual)

    try {
      const next = await api.generateShoppingList(activeHouseholdId)
      setShoppingList(next)
      const nextEntries = next?.entries ?? []
      const addedCount = nextEntries.filter((entry) => !beforeIds.has(entry.item_id)).length

      if (addedCount > 0) {
        setNotice({
          text:
            hadManual
              ? `Added ${addedCount} low-stock item${addedCount === 1 ? '' : 's'}. Your manually added items were kept.`
              : `Added ${addedCount} low-stock item${addedCount === 1 ? '' : 's'} based on your stock and cooking history.`,
        })
      } else if (nextEntries.length > 0) {
        setNotice({
          text: 'Your list is already up to date — no new low-stock items to add.',
        })
      } else {
        setNotice({
          text: 'No low-stock items found — your kitchen looks well stocked!',
        })
      }
    } catch (err) {
      setError(err.message || 'Could not generate the shopping list')
    } finally {
      setGenerating(false)
    }
  }

  const handleQuickAdd = async (itemId) => {
    if (activeHouseholdId === null) return
    setError('')
    const next = await api.addShoppingListEntry(activeHouseholdId, { item_id: itemId })
    setShoppingList(next)
  }

  const handleBoughtChange = async (entry, isBought) => {
    if (activeHouseholdId === null) return
    setError('')
    const previous = shoppingList
    // Optimistic update so ticking items while shopping feels instantaneous.
    setShoppingList((current) => {
      if (!current) return current
      return {
        ...current,
        entries: current.entries.map((item) =>
          item.id === entry.id ? { ...item, is_bought: isBought } : item,
        ),
      }
    })
    try {
      const updated = await api.updateShoppingListEntry(activeHouseholdId, entry.id, {
        is_bought: isBought,
      })
      setShoppingList(updated)
    } catch (err) {
      setShoppingList(previous)
      setError(err.message || 'Could not update the shopping-list item')
    }
  }

  const handleRemoveEntry = async (entry) => {
    if (activeHouseholdId === null) return
    setRemovingIds((prev) => new Set(prev).add(entry.id))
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
      setRemovingIds((prev) => {
        const next = new Set(prev)
        next.delete(entry.id)
        return next
      })
    }
  }

  const handleClearList = async () => {
    if (activeHouseholdId === null) return
    setClearing(true)
    setError('')
    try {
      await api.clearShoppingList(activeHouseholdId)
      setShoppingList(null)
      setClearConfirmationOpen(false)
      setNotice(null)
    } catch (err) {
      setError(err.message || 'Could not clear the shopping list')
    } finally {
      setClearing(false)
    }
  }

  const handleClearClick = () => {
    // If every item is already checked off, clear without a redundant confirmation popup.
    if (allBought) {
      handleClearList()
    } else {
      setClearConfirmationOpen(true)
    }
  }

  const handleCopyList = async () => {
    const ordered = [...unboughtEntries, ...boughtEntries]
    const text = formatShoppingListForCopy(ordered)
    if (!text) return
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } else {
      setError('Could not copy the shopping list to your clipboard.')
    }
  }

  const handleCompleteShopping = async (payload) => {
    if (activeHouseholdId === null) return
    setCompleting(true)
    setCompleteError('')
    setError('')
    try {
      const result = await api.completeShoppingList(activeHouseholdId, payload)
      setShoppingList(result.remaining_list)
      setHistoryTrips((prev) => [result.trip, ...prev])
      setCompleteDialogOpen(false)
      setNotice({
        text:
          result.synced_inventory_count > 0
            ? `Shopping trip saved! ${result.synced_inventory_count} item${
                result.synced_inventory_count === 1 ? '' : 's'
              } added to your inventory.`
            : 'Shopping trip completed and saved to Past trips.',
        showInventoryLink: result.synced_inventory_count > 0,
      })
    } catch (err) {
      setCompleteError(err.message || 'Could not complete the shopping trip')
    } finally {
      setCompleting(false)
    }
  }

  const handleReaddTrip = async (tripId) => {
    if (activeHouseholdId === null) return
    setBusyTripId(tripId)
    setError('')
    try {
      const next = await api.readdShoppingTrip(activeHouseholdId, tripId)
      setShoppingList(next)
      setActiveTab('list')
      setNotice({ text: 'Items from your past trip were added to the active shopping list.' })
    } catch (err) {
      setError(err.message || 'Could not re-add items from that trip')
    } finally {
      setBusyTripId(null)
    }
  }

  const handleDeleteTrip = async (tripId) => {
    if (activeHouseholdId === null) return
    setBusyTripId(tripId)
    setError('')
    try {
      await api.deleteShoppingTrip(activeHouseholdId, tripId)
      setHistoryTrips((prev) => prev.filter((trip) => trip.id !== tripId))
    } catch (err) {
      setError(err.message || 'Could not delete the shopping trip')
    } finally {
      setBusyTripId(null)
    }
  }

  const actionBusy = generating || clearing || completing

  return (
    <section className="w-full space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="m-0 text-[clamp(32px,5vw,48px)] font-bold tracking-[-1.5px] text-[#253b2d]">
            Shopping
          </h1>
        </div>

        {activeHousehold && !pageLoading && (
          <div
            role="tablist"
            aria-label="Shopping views"
            className="inline-flex self-start rounded-2xl border border-[#dfe5d9] bg-[#f4f7f1] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'list'}
              onClick={() => setActiveTab('list')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'list'
                  ? 'bg-white text-[#253b2d] shadow-xs'
                  : 'text-[#616d60] hover:text-[#253b2d]'
              }`}
            >
              <ShoppingBasket size={15} aria-hidden="true" />
              Active list
              {totalCount > 0 && (
                <span className="rounded-full bg-[#eef4ea] px-2 py-0.5 text-xs font-bold text-[#36583b]">
                  {totalCount}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === 'history'
                  ? 'bg-white text-[#253b2d] shadow-xs'
                  : 'text-[#616d60] hover:text-[#253b2d]'
              }`}
            >
              <History size={15} aria-hidden="true" />
              Past trips
              {historyTrips.length > 0 && (
                <span className="rounded-full bg-[#e8ede4] px-2 py-0.5 text-xs font-bold text-[#4a5949]">
                  {historyTrips.length}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {(householdsError || error) && (
        <div
          role="alert"
          className="rounded-2xl border border-[#f5c2c0] bg-[#fdf2f2] px-4 py-3 text-sm font-medium text-[#b42318]"
        >
          {error || householdsError}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#cfe0c9] bg-[#f1f7ee] px-4 py-3 text-sm font-medium text-[#28472d]"
        >
          <span>{notice.text}</span>
          {notice.showInventoryLink && (
            <Link
              to="/inventory"
              className="inline-flex items-center gap-1 font-semibold text-[#36583b] underline underline-offset-2 hover:text-[#243d28]"
            >
              View inventory
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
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
      ) : activeTab === 'history' ? (
        <ShoppingHistoryView
          trips={historyTrips}
          loading={historyLoading}
          error={historyError}
          onRetry={() => loadHistory(activeHouseholdId)}
          onReaddTrip={handleReaddTrip}
          onDeleteTrip={handleDeleteTrip}
          busyTripId={busyTripId}
        />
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
        <div className="overflow-visible rounded-3xl border border-[#e6ebe1] bg-white">
          <div className="flex flex-col gap-3 border-b border-[#edf0e9] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="m-0 text-lg font-bold text-[#253b2d]">{activeHousehold.name}</h2>
              {totalCount > 0 && (
                <p className="m-0 mt-0.5 text-xs text-[#6f786d]">
                  {boughtCount} of {totalCount} bought
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {totalCount > 0 && (
                <button
                  type="button"
                  className={secondaryButtonClass}
                  disabled={actionBusy}
                  onClick={handleCopyList}
                >
                  {copied ? (
                    <Check size={16} className="text-[#2d6a3e]" aria-hidden="true" />
                  ) : (
                    <Copy size={16} aria-hidden="true" />
                  )}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              )}

              <button
                type="button"
                className={allBought ? secondaryButtonClass : primaryButtonClass}
                disabled={actionBusy}
                onClick={handleGenerate}
              >
                {generating ? (
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                ) : totalCount > 0 ? (
                  <RefreshCw size={16} aria-hidden="true" />
                ) : (
                  <Sparkles size={16} aria-hidden="true" />
                )}
                {totalCount > 0 ? 'Refresh low stock' : 'Generate list'}
              </button>

              {allBought && (
                <button
                  type="button"
                  className={primaryButtonClass}
                  disabled={actionBusy}
                  onClick={() => {
                    setCompleteError('')
                    setCompleteDialogOpen(true)
                  }}
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  Complete shopping
                </button>
              )}

              {totalCount > 0 && (
                <button
                  type="button"
                  className={`${secondaryButtonClass} !text-[#a33d2c]`}
                  disabled={actionBusy}
                  onClick={handleClearClick}
                >
                  {clearing ? (
                    <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 size={16} aria-hidden="true" />
                  )}
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="border-b border-[#edf0e9] px-5 py-3.5 sm:px-6">
            <QuickAddBar
              catalogItems={catalogIngredients}
              catalogLoading={catalogLoading}
              existingItemIds={existingItemIds}
              onAddItem={handleQuickAdd}
              onCatalogItemCreated={(created) =>
                setAllCatalogItems((prev) => [...prev, created])
              }
              disabled={actionBusy}
            />
          </div>

          {totalCount > 0 && (
            <div className="h-1.5 w-full bg-[#eef2ea]">
              <div
                className="h-full bg-[#36583b] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
                role="progressbar"
                aria-valuenow={boughtCount}
                aria-valuemin={0}
                aria-valuemax={totalCount}
                aria-label="Shopping progress"
              />
            </div>
          )}

          {totalCount === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f6f7f3] text-[#778071]">
                <ShoppingBasket size={25} aria-hidden="true" />
              </div>
              <h3 className="mb-1 mt-4 text-lg font-bold text-[#253b2d]">Nothing to buy yet</h3>
              <p className="mx-auto m-0 max-w-sm text-sm text-[#697065]">
                Search above to add ingredients, or tap <strong>Generate list</strong> to suggest
                low-stock staples.
              </p>
            </div>
          ) : (
            <div aria-live="polite">
              {unboughtEntries.length > 0 && (
                <ul className="m-0 list-none divide-y divide-[#edf0e9] p-0">
                  {unboughtEntries.map((entry) => (
                    <ShoppingItemRow
                      key={entry.id}
                      entry={entry}
                      imageUrl={
                        failedImages.has(entry.item_id)
                          ? null
                          : getItemImageUrl(entry.item, 'small')
                      }
                      onImageError={() =>
                        setFailedImages((current) => new Set(current).add(entry.item_id))
                      }
                      onToggleBought={handleBoughtChange}
                      onRemove={handleRemoveEntry}
                      removing={removingIds.has(entry.id)}
                    />
                  ))}
                </ul>
              )}

              {boughtEntries.length > 0 && (
                <div className={unboughtEntries.length > 0 ? 'border-t border-[#e6ebe1]' : ''}>
                  <div className="bg-[#f7f9f4] px-5 py-2 text-xs font-semibold uppercase tracking-wide text-[#6b7568] sm:px-6">
                    Bought ({boughtEntries.length})
                  </div>
                  <ul className="m-0 list-none divide-y divide-[#edf0e9] p-0">
                    {boughtEntries.map((entry) => (
                      <ShoppingItemRow
                        key={entry.id}
                        entry={entry}
                        imageUrl={
                          failedImages.has(entry.item_id)
                            ? null
                            : getItemImageUrl(entry.item, 'small')
                        }
                        onImageError={() =>
                          setFailedImages((current) => new Set(current).add(entry.item_id))
                        }
                        onToggleBought={handleBoughtChange}
                        onRemove={handleRemoveEntry}
                        removing={removingIds.has(entry.id)}
                      />
                    ))}
                  </ul>
                </div>
              )}

              {boughtCount > 0 && (
                <div
                  className={`flex flex-col gap-3 rounded-b-3xl border-t px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 ${
                    allBought
                      ? 'border-[#cfe0c9] bg-[#f1f7ee]'
                      : 'border-[#edf0e9] bg-[#fafbf8]'
                  }`}
                >
                  <div>
                    <p className="m-0 text-sm font-bold text-[#253b2d]">
                      {allBought
                        ? 'All items checked off!'
                        : `${boughtCount} of ${totalCount} items bought`}
                    </p>
                    <p className="m-0 mt-0.5 text-xs text-[#647063]">
                      {allBought
                        ? 'Finish this trip to save it to history and optionally restock your inventory.'
                        : 'Finish now to save bought items and keep the rest for later.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={primaryButtonClass}
                    disabled={actionBusy}
                    onClick={() => {
                      setCompleteError('')
                      setCompleteDialogOpen(true)
                    }}
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    {allBought
                      ? 'Complete shopping'
                      : `Complete shopping (${boughtCount} bought)`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {clearConfirmationOpen && (
        <ClearListDialog
          unboughtCount={unboughtCount}
          onCancel={() => setClearConfirmationOpen(false)}
          onConfirm={handleClearList}
          saving={clearing}
        />
      )}

      {completeDialogOpen && boughtEntries.length > 0 && (
        <CompleteShoppingDialog
          householdId={activeHouseholdId}
          boughtEntries={boughtEntries}
          unboughtCount={unboughtCount}
          onCancel={() => {
            setCompleteError('')
            setCompleteDialogOpen(false)
          }}
          onConfirm={handleCompleteShopping}
          saving={completing}
          error={completeError}
        />
      )}
    </section>
  )
}

export default ShoppingPage
