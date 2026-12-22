import { useState } from 'react'
import { LoaderCircle, LogOut } from 'lucide-react'
import { api } from '../../services/api'

/** Content of the leave panel (rendered inside GrowPanel), for members only. */
function LeaveHouseholdConfirm({ household, onLeft, onClose }) {
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState('')

  const handleLeave = async () => {
    setLeaving(true)
    setError('')
    try {
      await api.leaveHousehold(household.id)
      onClose()
      onLeft(household.id)
    } catch (err) {
      setError(err?.message || 'Could not leave the house. Please try again.')
      setLeaving(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#fff1ed] text-[#a33d2c]">
        <LogOut aria-hidden="true" size={26} />
      </span>
      <h2 className="m-0 text-xl font-bold text-[#253b2d]">Leave {household.name}?</h2>
      <p className="m-0 max-w-xs text-sm text-[#6d7268]">
        You will no longer see its inventory and shopping list. What you added stays in the house.
        To come back, the admin has to invite you again.
      </p>

      {error && (
        <p
          role="alert"
          className="m-0 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {error}
        </p>
      )}

      <div className="mt-2 flex w-full max-w-xs flex-col gap-2.5">
        <button
          type="button"
          disabled={leaving}
          onClick={handleLeave}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#a33d2c] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {leaving && <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />}
          Yes, leave
        </button>
        <button
          type="button"
          disabled={leaving}
          onClick={onClose}
          className="h-11 rounded-xl px-5 text-sm font-semibold text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-60"
        >
          Stay
        </button>
      </div>
    </div>
  )
}

export default LeaveHouseholdConfirm
