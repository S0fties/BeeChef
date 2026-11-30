import { useState } from 'react'
import { LoaderCircle, UserMinus, Users } from 'lucide-react'
import { api } from '../../services/api'
import RoleBadge from './RoleBadge.jsx'

/**
 * Members of the selected house. Owners can remove anyone except the owner;
 * every removal goes through an inline confirmation step first.
 */
function HouseMembersList({ household, members, loading, error, onRemoved }) {
  const [confirmingId, setConfirmingId] = useState(null)
  const [removingId, setRemovingId] = useState(null)
  const [removeError, setRemoveError] = useState('')

  const isOwner = household.role === 'owner'

  const handleRemove = async (member) => {
    setRemovingId(member.user_id)
    setRemoveError('')
    try {
      await api.removeHouseholdMember(household.id, member.user_id)
      onRemoved(member.user_id)
    } catch (err) {
      setRemoveError(err?.message || 'Could not remove the member. Please try again.')
    } finally {
      setRemovingId(null)
      setConfirmingId(null)
    }
  }

  const shownError = error || removeError

  return (
    <section
      aria-labelledby="house-members-title"
      className="rounded-[22px] border border-[#eeefe8] bg-white p-5 shadow-sm"
    >
      <div className="flex items-center gap-2">
        <Users aria-hidden="true" size={18} className="text-[#36583b]" />
        <h3 id="house-members-title" className="m-0 text-base font-bold text-[#253b2d]">
          Members
        </h3>
        {!loading && !error && (
          <span className="text-sm text-[#81867c]">({members.length})</span>
        )}
      </div>

      {shownError && (
        <p
          role="alert"
          className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {shownError}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-6 text-[#52704d]">
          <LoaderCircle aria-label="Loading members" size={22} className="animate-spin" />
        </div>
      ) : (
        !error && (
          <ul className="m-0 mt-3 list-none space-y-2 p-0" aria-live="polite">
            {members.map((member) => {
              const removable = isOwner && member.role !== 'owner'
              const confirming = confirmingId === member.user_id
              return (
                <li
                  key={member.user_id}
                  aria-label={`@${member.user_name}`}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#eeefe8] p-3"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#edf2e8] font-bold text-[#456346]">
                    {(member.name || member.user_name).charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate text-sm font-semibold text-[#2e4433]">
                      {member.name} {member.surname}
                    </p>
                    <p className="m-0 mt-0.5 truncate text-xs text-[#81867c]">
                      @{member.user_name}
                    </p>
                  </div>
                  <RoleBadge role={member.role} />

                  {removable && !confirming && (
                    <button
                      type="button"
                      disabled={removingId !== null}
                      onClick={() => setConfirmingId(member.user_id)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#a33d2c] transition hover:bg-[#fff1ed] disabled:opacity-50"
                      aria-label={`Remove @${member.user_name}`}
                      title="Remove from house"
                    >
                      <UserMinus aria-hidden="true" size={18} />
                    </button>
                  )}

                  {removable && confirming && (
                    <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                      <span className="text-xs text-[#7a2e21]">Remove @{member.user_name}?</span>
                      <button
                        type="button"
                        disabled={removingId !== null}
                        onClick={() => handleRemove(member)}
                        className="flex items-center gap-1.5 rounded-xl bg-[#a33d2c] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {removingId === member.user_id && (
                          <LoaderCircle aria-hidden="true" size={14} className="animate-spin" />
                        )}
                        Yes, remove
                      </button>
                      <button
                        type="button"
                        disabled={removingId !== null}
                        onClick={() => setConfirmingId(null)}
                        className="rounded-xl px-3 py-1.5 text-xs font-medium text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )
      )}
    </section>
  )
}

export default HouseMembersList
