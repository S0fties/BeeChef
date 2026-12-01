import { useEffect, useState } from 'react'
import { ArrowLeft, LoaderCircle, UserMinus, UserPlus } from 'lucide-react'
import { api } from '../../services/api'
import AddMemberView from './AddMemberView.jsx'
import MemberRow from './MemberRow.jsx'
import { roleLabel } from './householdRoles.js'

// Mirrors the HouseholdName constraint in the backend schema.
const MAX_NAME_LENGTH = 100

const memberCount = (count) => `${count} ${count === 1 ? 'member' : 'members'}`

/**
 * Admin-only dialog opened from the household bar's pencil icon. It has two
 * steps that share one dialog: "Edit household" (rename, view and remove
 * members) and "Add member" (invite accepted friends). Members are loaded once
 * and kept while the admin moves between the two steps.
 */
function EditHouseholdDialog({ household, onSaved, onClose, onMembersChanged }) {
  const [view, setView] = useState('edit')

  const [name, setName] = useState(household.name)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const [members, setMembers] = useState(null)
  const [membersError, setMembersError] = useState('')
  const [confirmingId, setConfirmingId] = useState(null)
  const [removingId, setRemovingId] = useState(null)

  const trimmedName = name.trim()
  const canSave = trimmedName !== '' && trimmedName !== household.name && !saving

  useEffect(() => {
    let ignore = false
    api
      .listHouseholdMembers(household.id)
      .then((data) => {
        if (!ignore) setMembers(data)
      })
      .catch((err) => {
        if (!ignore) setMembersError(err?.message || 'Could not load the members.')
      })
    return () => {
      ignore = true
    }
  }, [household.id])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const handleSave = async (event) => {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    setSaveError('')
    try {
      const updated = await api.updateHousehold(household.id, { name: trimmedName })
      onSaved(updated)
      onClose()
    } catch (err) {
      setSaveError(err?.message || 'Could not save the household. Please try again.')
      setSaving(false)
    }
  }

  const handleRemove = async (member) => {
    setRemovingId(member.user_id)
    setMembersError('')
    try {
      await api.removeHouseholdMember(household.id, member.user_id)
      setMembers((current) => current.filter((item) => item.user_id !== member.user_id))
      onMembersChanged?.()
    } catch (err) {
      setMembersError(err?.message || 'Could not remove the member. Please try again.')
    } finally {
      setRemovingId(null)
      setConfirmingId(null)
    }
  }

  const isAddView = view === 'add'
  const title = isAddView ? 'Add member' : 'Edit household'
  const memberIds = new Set((members ?? []).map((member) => member.user_id))

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-[#17251c]/40 p-0 pb-[env(safe-area-inset-bottom)] backdrop-blur-[2px] sm:items-center sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-household-title"
        className="max-h-[min(88dvh,760px)] w-full max-w-[480px] overflow-y-auto rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-6"
      >
        <header className="flex items-center gap-2 border-b border-[#eeefe8] pb-3">
          <button
            type="button"
            onClick={isAddView ? () => setView('edit') : onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#36583b] transition hover:bg-[#f1f3ed]"
            aria-label="Back"
          >
            <ArrowLeft aria-hidden="true" size={18} />
          </button>
          <h2 id="edit-household-title" className="m-0 text-base font-bold text-[#253b2d]">
            {title}
          </h2>
        </header>

        <div className="pt-4">
          {isAddView ? (
            <AddMemberView household={household} memberIds={memberIds} />
          ) : (
            <>
              <form onSubmit={handleSave}>
                <label
                  htmlFor="edit-household-name"
                  className="block text-xs font-semibold text-[#253b2d]"
                >
                  Household name
                </label>
                <input
                  id="edit-household-name"
                  type="text"
                  required
                  maxLength={MAX_NAME_LENGTH}
                  value={name}
                  disabled={saving}
                  onChange={(event) => setName(event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#dfe3d8] px-3 py-2 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none disabled:bg-[#f6f6f1]"
                />

                {saveError && (
                  <p
                    role="alert"
                    className="mb-0 mt-3 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
                  >
                    {saveError}
                  </p>
                )}

                <div className="mt-3 flex gap-2">
                  <button
                    type="submit"
                    disabled={!canSave}
                    className="flex items-center gap-2 rounded-lg bg-[#253b2d] px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {saving && <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />}
                    Save changes
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={onClose}
                    className="rounded-lg border border-[#dfe3d8] px-4 py-2 text-sm font-medium text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>

              <div className="mt-6 flex items-center justify-between">
                <h3 className="m-0 text-sm font-bold text-[#253b2d]">Members</h3>
                {members && (
                  <span className="text-xs text-[#81867c]">{memberCount(members.length)}</span>
                )}
              </div>

              {membersError && (
                <p
                  role="alert"
                  className="mb-0 mt-3 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
                >
                  {membersError}
                </p>
              )}

              {members === null && !membersError && (
                <div className="flex justify-center py-6 text-[#52704d]">
                  <LoaderCircle aria-label="Loading members" size={22} className="animate-spin" />
                </div>
              )}

              {members && (
                <ul aria-label="Members" className="m-0 mt-1 list-none p-0">
                  {members.map((member) => {
                    const removable = member.role !== 'owner'
                    const confirming = confirmingId === member.user_id
                    return (
                      <MemberRow key={member.user_id} person={member}>
                        <span className="text-xs text-[#81867c]">{roleLabel(member.role)}</span>
                        {removable && !confirming && (
                          <button
                            type="button"
                            disabled={removingId !== null}
                            onClick={() => setConfirmingId(member.user_id)}
                            aria-label={`Remove @${member.user_name}`}
                            title="Remove from household"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#f1d3cc] text-[#a33d2c] transition hover:bg-[#fff1ed] disabled:opacity-50"
                          >
                            <UserMinus aria-hidden="true" size={15} />
                          </button>
                        )}
                        {removable && confirming && (
                          <div className="flex w-full items-center justify-end gap-2">
                            <span className="text-xs text-[#7a2e21]">
                              Remove @{member.user_name}?
                            </span>
                            <button
                              type="button"
                              disabled={removingId !== null}
                              onClick={() => handleRemove(member)}
                              className="flex items-center gap-1.5 rounded-lg bg-[#a33d2c] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                            >
                              {removingId === member.user_id && (
                                <LoaderCircle aria-hidden="true" size={13} className="animate-spin" />
                              )}
                              Yes, remove
                            </button>
                            <button
                              type="button"
                              disabled={removingId !== null}
                              onClick={() => setConfirmingId(null)}
                              className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
                            >
                              Keep
                            </button>
                          </div>
                        )}
                      </MemberRow>
                    )
                  })}
                </ul>
              )}

              <button
                type="button"
                onClick={() => setView('add')}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#253b2d] px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                <UserPlus aria-hidden="true" size={16} />
                Add member
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

export default EditHouseholdDialog
