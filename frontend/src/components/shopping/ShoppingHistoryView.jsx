import { useState } from 'react'
import {
  Check,
  ChevronDown,
  Copy,
  History,
  LoaderCircle,
  PackageCheck,
  RotateCcw,
  Trash2,
  Utensils,
} from 'lucide-react'
import { getItemImageUrl } from '../../api/inventory.js'
import { copyTextToClipboard, formatShoppingListForCopy } from '../../utils/shoppingText.js'
import { formatTimeAgo } from '../../utils/timeAgo.js'

function formatTripDate(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function ShoppingHistoryView({
  trips,
  loading,
  error,
  onRetry,
  onReaddTrip,
  onDeleteTrip,
  busyTripId,
}) {
  const [expandedIds, setExpandedIds] = useState(() =>
    trips.length > 0 ? new Set([trips[0].id]) : new Set(),
  )
  const [copiedTripId, setCopiedTripId] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [failedImages, setFailedImages] = useState(() => new Set())

  const toggleExpand = (tripId) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(tripId)) next.delete(tripId)
      else next.add(tripId)
      return next
    })
  }

  const handleCopyTrip = async (trip) => {
    const text = formatShoppingListForCopy(trip.items)
    if (!text) return
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedTripId(trip.id)
      setTimeout(() => {
        setCopiedTripId((current) => (current === trip.id ? null : current))
      }, 2000)
    }
  }

  if (loading) {
    return (
      <div
        role="status"
        className="rounded-3xl border border-[#e6ebe1] bg-white py-14 text-center text-sm text-[#697065]"
      >
        Loading past shopping trips...
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-[#e6ebe1] bg-white px-6 py-12 text-center">
        <p className="mb-4 text-sm text-[#b42318]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#dfe3d8] bg-white px-4 py-2 text-sm font-semibold text-[#36583b] hover:bg-[#f4f6f1]"
        >
          Try again
        </button>
      </div>
    )
  }

  if (trips.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-[#d7dfd1] bg-white px-6 py-14 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f4f7f1] text-[#6d7c6a]">
          <History size={25} aria-hidden="true" />
        </div>
        <h2 className="mb-1 mt-4 text-lg font-bold text-[#253b2d]">No past shopping trips yet</h2>
        <p className="mx-auto m-0 max-w-sm text-sm text-[#697065]">
          When you tick items and complete a shopping trip, it will be saved here for easy reuse.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {trips.map((trip) => {
        const isOpen = expandedIds.has(trip.id)
        const isBusy = busyTripId === trip.id
        const isCopied = copiedTripId === trip.id
        const isConfirmingDelete = confirmDeleteId === trip.id

        return (
          <article
            key={trip.id}
            className="overflow-hidden rounded-3xl border border-[#e6ebe1] bg-white"
          >
            <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleExpand(trip.id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={`shrink-0 text-[#5d705c] transition-transform ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#253b2d]">
                      {formatTripDate(trip.completed_at)}
                    </span>
                    <span className="text-xs text-[#7c8478]">{formatTimeAgo(trip.completed_at)}</span>
                    <span className="rounded-full bg-[#f1f5ed] px-2.5 py-0.5 text-xs font-semibold text-[#36583b]">
                      {trip.items.length} item{trip.items.length === 1 ? '' : 's'}
                    </span>
                    {trip.synced_to_inventory && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f3ea] px-2.5 py-0.5 text-xs font-semibold text-[#2d6a3e]">
                        <PackageCheck size={12} aria-hidden="true" />
                        Added to inventory
                      </span>
                    )}
                  </div>
                  {trip.completed_by_name && (
                    <p className="m-0 mt-0.5 text-xs text-[#7c8478]">
                      Completed by {trip.completed_by_name}
                    </p>
                  )}
                </div>
              </button>

              <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:pl-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleCopyTrip(trip)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dfe3d8] bg-white px-3 text-xs font-semibold text-[#36583b] transition hover:bg-[#f4f6f1] disabled:opacity-50"
                >
                  {isCopied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {isCopied ? 'Copied!' : 'Copy'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onReaddTrip(trip.id)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#eef4ea] px-3 text-xs font-semibold text-[#2d4e32] transition hover:bg-[#e1ecdb] disabled:opacity-50"
                >
                  {isBusy ? (
                    <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <RotateCcw size={14} aria-hidden="true" />
                  )}
                  Add to list
                </button>
                {isConfirmingDelete ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setConfirmDeleteId(null)
                        onDeleteTrip(trip.id)
                      }}
                      className="inline-flex h-9 items-center rounded-xl bg-[#a33d2c] px-3 text-xs font-semibold text-white hover:bg-[#873225] disabled:opacity-50"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(null)}
                      className="inline-flex h-9 items-center rounded-xl border border-[#dfe3d8] bg-white px-2.5 text-xs font-semibold text-[#697065] hover:bg-[#f4f6f1]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-label="Delete shopping trip"
                    onClick={() => setConfirmDeleteId(trip.id)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#9b5b4f] transition hover:bg-[#fff1ed] hover:text-[#a33d2c] disabled:opacity-50"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {isOpen && (
              <ul className="m-0 list-none divide-y divide-[#f0f3ec] border-t border-[#edf0e9] bg-[#fcfdfb] p-0">
                {trip.items.map((entry) => {
                  const imgKey = `${trip.id}-${entry.id}`
                  const imageUrl = failedImages.has(imgKey)
                    ? null
                    : getItemImageUrl(entry.item || { name: entry.item_name }, 'small')
                  return (
                    <li
                      key={entry.id}
                      className="flex items-center gap-3 px-5 py-2.5 sm:px-6"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#eef1ea] bg-white">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt=""
                            onError={() => setFailedImages((prev) => new Set(prev).add(imgKey))}
                            className="h-6 w-6 object-contain"
                            loading="lazy"
                          />
                        ) : (
                          <Utensils size={14} className="text-[#5f7a61]" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#253b2d]">
                        {entry.item_name}
                      </span>
                      {entry.quantity != null && (
                        <span className="text-xs font-medium text-[#6f786d]">
                          {entry.quantity} {entry.unit || ''}
                        </span>
                      )}
                      {entry.added_to_inventory && (
                        <span className="rounded-full bg-[#eef4ea] px-2 py-0.5 text-[11px] font-medium text-[#36583b]">
                          In inventory
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </article>
        )
      })}
    </div>
  )
}

export default ShoppingHistoryView
