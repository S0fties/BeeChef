import { useState } from 'react'
import { LoaderCircle, Pencil, Trash2 } from 'lucide-react'
import { api } from '../../services/api'
import RoleBadge from './RoleBadge.jsx'

// Mirrors the HouseholdName constraint in the backend schema.
const MAX_NAME_LENGTH = 100

/**
 * Name, role and owner-only settings (rename, delete) of the selected house.
 * The parent should key this component by house id so edit state never leaks
 * from one house to another.
 */
function HouseDetailsCard({ household, onRenamed, onDeleted }) {
  // 'view' | 'rename' | 'confirm-delete'
  const [mode, setMode] = useState('view')
  const [draftName, setDraftName] = useState(household.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const isOwner = household.role === 'owner'
  const trimmedDraft = draftName.trim()

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setDraftName(household.name)
    setError('')
  }

  const handleRename = async (event) => {
    event.preventDefault()
    if (!trimmedDraft || busy) return
    setBusy(true)
    setError('')
    try {
      const updated = await api.updateHousehold(household.id, { name: trimmedDraft })
      onRenamed(updated)
      setMode('view')
    } catch (err) {
      setError(err?.message || 'Could not rename the house. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    setBusy(true)
    setError('')
    try {
      await api.deleteHousehold(household.id)
      onDeleted(household.id)
    } catch (err) {
      setError(err?.message || 'Could not delete the house. Please try again.')
      setBusy(false)
    }
  }

  return (
    <section
      aria-label="House details"
      className="rounded-[22px] border border-[#eeefe8] bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <h2 className="m-0 truncate text-2xl font-bold tracking-[-0.5px] text-[#253b2d]">
            {household.name}
          </h2>
          <RoleBadge role={household.role} />
        </div>

        {isOwner && mode === 'view' && (
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => switchMode('rename')}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#36583b] transition hover:bg-[#f1f3ed]"
              aria-label="Rename house"
              title="Rename house"
            >
              <Pencil aria-hidden="true" size={18} />
            </button>
            <button
              type="button"
              onClick={() => switchMode('confirm-delete')}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#a33d2c] transition hover:bg-[#fff1ed]"
              aria-label="Delete house"
              title="Delete house"
            >
              <Trash2 aria-hidden="true" size={18} />
            </button>
          </div>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {error}
        </p>
      )}

      {mode === 'rename' && (
        <form onSubmit={handleRename} className="mt-4">
          <label
            htmlFor="rename-house-name"
            className="block text-sm font-medium text-[#253b2d]"
          >
            New house name
          </label>
          <div className="mt-1 flex flex-col gap-2 sm:flex-row">
            <input
              id="rename-house-name"
              type="text"
              required
              maxLength={MAX_NAME_LENGTH}
              value={draftName}
              disabled={busy}
              onChange={(event) => setDraftName(event.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-[#dfe3d8] px-3 py-2.5 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none disabled:bg-[#f6f6f1]"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={!trimmedDraft || busy}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#253b2d] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy && <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />}
                Save
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => switchMode('view')}
                className="flex-1 rounded-xl px-4 py-2.5 text-sm font-medium text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {mode === 'confirm-delete' && (
        <div className="mt-4 rounded-2xl bg-[#fff1ed] p-4">
          <p className="m-0 text-sm text-[#7a2e21]">
            <strong>Delete {household.name}?</strong> Its inventory and members will be
            removed for everyone. This cannot be undone.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="flex items-center gap-2 rounded-xl bg-[#a33d2c] px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy && <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />}
              Yes, delete
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => switchMode('view')}
              className="rounded-xl px-4 py-2 text-sm font-medium text-[#536453] transition hover:bg-white/60 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

export default HouseDetailsCard
