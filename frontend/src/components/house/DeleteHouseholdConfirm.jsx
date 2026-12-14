import { useState } from 'react'
import { LoaderCircle, TriangleAlert } from 'lucide-react'
import { api } from '../../services/api'

/**
 * Content of the delete panel (rendered inside GrowPanel on a red surface).
 * Replaces DeleteHouseholdDialog: same API call, no modal of its own.
 */
function DeleteHouseholdConfirm({ household, onDeleted, onClose }) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const handleDelete = async () => {
    setDeleting(true)
    setError('')
    try {
      await api.deleteHousehold(household.id)
      onClose()
      onDeleted(household.id)
    } catch (err) {
      setError(err?.message || 'Could not delete the household. Please try again.')
      setDeleting(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-6 text-center text-white">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15">
        <TriangleAlert aria-hidden="true" size={34} />
      </span>
      <h2 className="m-0 text-2xl font-extrabold">Delete {household.name}?</h2>
      <p className="m-0 max-w-xs text-sm text-white/90">
        The house will be deleted with its inventory, members and invitations.{' '}
        <strong>This cannot be undone.</strong>
      </p>

      {error && (
        <p role="alert" className="m-0 rounded-xl bg-white px-4 py-3 text-sm font-medium text-[#a33d2c]">
          {error}
        </p>
      )}

      <div className="mt-2 flex w-full max-w-xs flex-col gap-2.5">
        <button
          type="button"
          disabled={deleting}
          onClick={handleDelete}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-5 text-base font-bold text-[#a33d2c] transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {deleting && <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />}
          Yes, delete forever
        </button>
        <button
          type="button"
          disabled={deleting}
          onClick={onClose}
          className="h-11 rounded-xl border border-white/60 px-5 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

export default DeleteHouseholdConfirm