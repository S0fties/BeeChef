import { useState } from 'react'
import { LoaderCircle, Trash2 } from 'lucide-react'
import { api } from '../../services/api'

function DeleteHouseholdDialog({ household, onDeleted, onClose }) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const handleDelete = async () => {
    setDeleting(true)
    setError('')
    try {
      await api.deleteHousehold(household.id)
      onDeleted(household.id)
    } catch (err) {
      setError(err?.message || 'Could not delete the household. Please try again.')
      setDeleting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-[#17251c]/40 p-0 pb-[env(safe-area-inset-bottom)] backdrop-blur-[2px] sm:items-center sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget && !deleting) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-household-title"
        className="w-full max-w-[440px] rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-7"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff1ed] text-[#a33d2c]">
            <Trash2 aria-hidden="true" size={18} />
          </span>
          <h2 id="delete-household-title" className="m-0 text-lg font-bold text-[#253b2d]">
            Delete household?
          </h2>
        </div>

        <p className="mb-0 mt-4 text-sm text-[#536453]">
          <strong className="text-[#253b2d]">{household.name}</strong> will be deleted with its
          inventory, members and invitations. This cannot be undone.
        </p>

        {error && (
          <p
            role="alert"
            className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="rounded-lg border border-[#dfe3d8] px-4 py-2 text-sm font-medium text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="flex items-center gap-2 rounded-lg bg-[#a33d2c] px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {deleting && <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />}
            Delete
          </button>
        </div>
      </section>
    </div>
  )
}

export default DeleteHouseholdDialog
