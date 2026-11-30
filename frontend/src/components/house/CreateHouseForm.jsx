import { useState } from 'react'
import { Home, LoaderCircle } from 'lucide-react'
import { api } from '../../services/api'

// Mirrors the HouseholdName constraint in the backend schema.
const MAX_NAME_LENGTH = 100

function CreateHouseForm({ onCreated }) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const trimmedName = name.trim()

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!trimmedName || saving) return

    setSaving(true)
    setError('')
    try {
      const created = await api.createHousehold({ name: trimmedName })
      setName('')
      onCreated(created)
    } catch (err) {
      setError(err?.message || 'Could not create the house. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      aria-label="Create a new house"
      onSubmit={handleSubmit}
      className="rounded-[22px] border border-[#eeefe8] bg-white p-5 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#edf2e8] text-[#36583b]">
          <Home aria-hidden="true" size={19} />
        </span>
        <div>
          <h2 className="m-0 text-base font-bold text-[#253b2d]">Create a new house</h2>
          <p className="m-0 text-xs text-[#81867c]">
            You will be the owner and can invite your friends.
          </p>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {error}
        </p>
      )}

      <label
        htmlFor="create-house-name"
        className="mt-4 block text-sm font-medium text-[#253b2d]"
      >
        House name
      </label>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        <input
          id="create-house-name"
          type="text"
          required
          maxLength={MAX_NAME_LENGTH}
          value={name}
          disabled={saving}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Softies House"
          className="min-w-0 flex-1 rounded-xl border border-[#dfe3d8] px-3 py-2.5 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none disabled:bg-[#f6f6f1]"
        />
        <button
          type="submit"
          // Keep a stable accessible name while the visible text switches to "Creating...".
          aria-label="Create house"
          aria-busy={saving}
          disabled={!trimmedName || saving}
          className="flex items-center justify-center gap-2 rounded-xl bg-[#253b2d] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving && <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />}
          {saving ? 'Creating...' : 'Create house'}
        </button>
      </div>
    </form>
  )
}

export default CreateHouseForm
