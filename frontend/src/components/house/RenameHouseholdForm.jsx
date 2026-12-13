import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { LoaderCircle, Pencil, X } from 'lucide-react'
import { api } from '../../services/api'

// Mirrors the HouseholdName constraint in the backend schema.
const MAX_NAME_LENGTH = 100

/**
 * Admin-only rename control: an oval pencil button that slides the rename row
 * open next to it. Render it with key={household.id} so it resets when the
 * user switches to another house.
 */
function RenameHouseholdForm({ household, onSaved, onEditingChange }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(household.name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const trimmedName = name.trim()
  const canSave = trimmedName !== '' && trimmedName !== household.name && !saving

  const toggle = () => {
    if (saving) return

    setEditing((current) => {
      const next = !current
      onEditingChange?.(next)
      return next
    })

    setName(household.name)
    setError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    setError('')
    try {
      const updated = await api.updateHousehold(household.id, { name: trimmedName })
      onSaved(updated)
      setEditing(false)
      onEditingChange?.(false)
    } catch (err) {
      setError(err?.message || 'Could not rename the house. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <button
        type="button"
        aria-label={editing ? 'Close rename' : 'Rename house'}
        aria-expanded={editing}
        title={editing ? 'Close' : 'Rename house'}
        onClick={toggle}
        className="flex h-10 w-14 shrink-0 items-center justify-center rounded-full border border-[#dfe3d8] bg-white text-[#36583b] shadow-sm transition hover:bg-[#f1f3ed]"
      >
        {editing ? <X aria-hidden="true" size={17} /> : <Pencil aria-hidden="true" size={17} />}
      </button>

      <AnimatePresence initial={false}>
        {editing && (
          <motion.div
            key="rename-row"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 'auto', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="min-w-0 overflow-hidden"
          >
            <form
              aria-label="Rename house"
              onSubmit={handleSubmit}
              className="w-[min(70vw,340px)] px-0.5 py-0.5"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  autoFocus
                  aria-label="House name"
                  maxLength={MAX_NAME_LENGTH}
                  value={name}
                  disabled={saving}
                  onChange={(event) => setName(event.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-[#dfe3d8] bg-white px-3 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none disabled:bg-[#f6f6f1]"
                />
                <button
                  type="submit"
                  disabled={!canSave}
                  className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-[#253b2d] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {saving && <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />}
                  Save
                </button>
              </div>
              {error && (
                <p role="alert" className="mb-0 mt-2 text-xs font-medium text-[#a33d2c]">
                  {error}
                </p>
              )}
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default RenameHouseholdForm