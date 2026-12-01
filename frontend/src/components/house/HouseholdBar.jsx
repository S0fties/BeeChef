import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, Home, Pencil, Plus, Trash2 } from 'lucide-react'
import DeleteHouseholdDialog from './DeleteHouseholdDialog.jsx'
import EditHouseholdDialog from './EditHouseholdDialog.jsx'
import { isAdmin, roleLabel } from './householdRoles.js'

/**
 * Active household control shown at the top of household pages (UI-03):
 * a selector that drops down the user's households, plus the admin-only
 * pencil (edit name and members) and trash (delete) icons.
 *
 * It only reports changes through callbacks; the parent owns the household
 * list, usually through the useHouseholds hook.
 */
function HouseholdBar({
  households,
  activeHousehold,
  onSelect,
  onUpdated,
  onDeleted,
  onMembersChanged,
  disabled = false,
  showManageLink = true,
}) {
  const [open, setOpen] = useState(false)
  // null | 'edit' | 'delete'
  const [dialog, setDialog] = useState(null)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!activeHousehold) return null

  const admin = isAdmin(activeHousehold)

  const choose = (household) => {
    setOpen(false)
    if (household.id !== activeHousehold.id) onSelect(household.id)
  }

  const handleOptionKeyDown = (event, household) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(household)
    }
  }

  const iconButtonClass =
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#dfe3d8] bg-white transition disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="flex items-center gap-2">
      <div ref={containerRef} className="relative min-w-0 flex-1 sm:max-w-[320px] sm:flex-none">
        <button
          type="button"
          aria-label="Choose household"
          aria-haspopup="listbox"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
          className="flex h-10 w-full items-center gap-2 rounded-lg border border-[#dfe3d8] bg-white px-3 text-left text-sm font-semibold text-[#253b2d] transition hover:border-[#c9d2c1] disabled:cursor-not-allowed disabled:opacity-50 sm:w-[260px]"
        >
          <Home aria-hidden="true" size={16} className="shrink-0 text-[#36583b]" />
          <span className="min-w-0 flex-1 truncate">{activeHousehold.name}</span>
          <ChevronDown
            aria-hidden="true"
            size={16}
            className={`shrink-0 text-[#777a72] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open && (
          <div className="absolute left-0 top-[calc(100%+6px)] z-20 w-[min(320px,calc(100vw-32px))] overflow-hidden rounded-xl border border-[#e3e7dc] bg-white shadow-lg">
            <div className="border-b border-[#eeefe8] px-4 py-3">
              <p className="m-0 text-sm font-bold text-[#253b2d]">Choose household</p>
              <p className="m-0 mt-0.5 truncate text-xs text-[#81867c]">
                Current: {activeHousehold.name}
              </p>
            </div>
            <ul role="listbox" aria-label="Households" className="m-0 max-h-72 list-none overflow-y-auto p-1.5">
              {households.map((household) => {
                const selected = household.id === activeHousehold.id
                return (
                  <li
                    key={household.id}
                    role="option"
                    aria-selected={selected}
                    tabIndex={0}
                    onClick={() => choose(household)}
                    onKeyDown={(event) => handleOptionKeyDown(event, household)}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 outline-none transition focus-visible:ring-2 focus-visible:ring-[#36583b] ${
                      selected ? 'bg-[#f1f4ed]' : 'hover:bg-[#f7f8f4]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate text-sm font-semibold text-[#253b2d]">
                        {household.name}
                      </p>
                      <p className="m-0 text-xs text-[#81867c]">{roleLabel(household.role)}</p>
                    </div>
                    {selected && <Check aria-hidden="true" size={16} className="text-[#36583b]" />}
                  </li>
                )
              })}
            </ul>
            {showManageLink && (
              <Link
                to="/household"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 border-t border-[#eeefe8] px-4 py-3 text-xs font-semibold text-[#36583b] hover:bg-[#f7f8f4]"
              >
                <Plus aria-hidden="true" size={14} />
                Create or join a house
              </Link>
            )}
          </div>
        )}
      </div>

      {admin && (
        <>
          <button
            type="button"
            aria-label="Edit household"
            title="Edit household"
            disabled={disabled}
            onClick={() => setDialog('edit')}
            className={`${iconButtonClass} text-[#36583b] hover:bg-[#f1f3ed]`}
          >
            <Pencil aria-hidden="true" size={16} />
          </button>
          <button
            type="button"
            aria-label="Delete household"
            title="Delete household"
            disabled={disabled}
            onClick={() => setDialog('delete')}
            className={`${iconButtonClass} text-[#a33d2c] hover:bg-[#fff1ed]`}
          >
            <Trash2 aria-hidden="true" size={16} />
          </button>
        </>
      )}

      {dialog === 'edit' && (
        <EditHouseholdDialog
          household={activeHousehold}
          onSaved={onUpdated}
          onMembersChanged={onMembersChanged}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <DeleteHouseholdDialog
          household={activeHousehold}
          onDeleted={(householdId) => {
            setDialog(null)
            onDeleted(householdId)
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}

export default HouseholdBar
