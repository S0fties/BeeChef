import { useEffect, useState } from 'react'
import { LoaderCircle, UserMinus, UserPlus, Users } from 'lucide-react'
import { api } from '../../services/api'
import AddMemberView from './AddMemberView.jsx'
import GrowPanel from './GrowPanel.jsx'
import MemberRow from './MemberRow.jsx'
import { isAdmin, roleLabel } from './householdRoles.js'

/**
 * Member list of the active house. Admins get an "Invite" button (opens a
 * panel with their friends) and a "Remove" toggle that shows a remove button
 * on every member except the admin; removing asks for confirmation first.
 *
 * Render it with key={household.id} so its state resets when the house changes.
 * onLoaded is called once the list, or its error, has taken its place.
 */
function HouseholdMembersCard({ household, onLoaded }) {
  const admin = isAdmin(household)
  // The loaded result remembers which house it answers, so a stale list is
  // never shown for another house while the new one is loading.
  const [result, setResult] = useState({ key: null, members: [], error: '' })
  const [removeMode, setRemoveMode] = useState(false)
  const [confirmingId, setConfirmingId] = useState(null)
  const [removingId, setRemovingId] = useState(null)
  const [removeError, setRemoveError] = useState('')

  useEffect(() => {
    let ignore = false
    api
      .listHouseholdMembers(household.id)
      .then((members) => {
        if (!ignore) setResult({ key: household.id, members, error: '' })
      })
      .catch((err) => {
        if (ignore) return
        setResult({
          key: household.id,
          members: [],
          error: err?.message || 'Could not load the members.',
        })
      })
      .finally(() => {
        if (!ignore) onLoaded()
      })
    return () => {
      ignore = true
    }
  }, [household.id, onLoaded])

  const loading = result.key !== household.id
  const hasRemovable = result.members.some((member) => member.role !== 'owner')
  const memberIds = new Set(result.members.map((member) => member.user_id))

  const handleRemove = async (member) => {
    setRemovingId(member.user_id)
    setRemoveError('')
    try {
      await api.removeHouseholdMember(household.id, member.user_id)
      setResult((current) => ({
        ...current,
        members: current.members.filter((item) => item.user_id !== member.user_id),
      }))
    } catch (err) {
      setRemoveError(err?.message || 'Could not remove the member. Please try again.')
    } finally {
      setRemovingId(null)
      setConfirmingId(null)
    }
  }

  return (
    <section
      aria-labelledby="household-members-title"
      className="rounded-[22px] border border-[#eeefe8] bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users aria-hidden="true" size={18} className="text-[#36583b]" />
          <h2 id="household-members-title" className="m-0 text-base font-bold text-[#253b2d]">
            Members
          </h2>
        </div>

        {admin && (
          <div className="flex items-center gap-2">
            <GrowPanel
              label="Invite a friend"
              title="Invite a friend"
              disabled={loading || Boolean(result.error)}
              triggerClassName="h-9 px-3 text-xs font-semibold text-[#36583b]"
              trigger={
                <>
                  <UserPlus aria-hidden="true" size={15} />
                  <span>Invite</span>
                </>
              }
            >
              <div className="p-4">
                <AddMemberView household={household} memberIds={memberIds} />
              </div>
            </GrowPanel>

            <button
              type="button"
              aria-pressed={removeMode}
              disabled={loading || !hasRemovable || removingId !== null}
              onClick={() => {
                setRemoveMode((current) => !current)
                setConfirmingId(null)
                setRemoveError('')
              }}
              className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                removeMode
                  ? 'border-[#a33d2c] bg-[#fff1ed] text-[#a33d2c]'
                  : 'border-[#dfe3d8] bg-white text-[#536453] hover:bg-[#f3f4ee]'
              }`}
            >
              <UserMinus aria-hidden="true" size={15} />
              {removeMode ? 'Done' : 'Remove'}
            </button>
          </div>
        )}
      </div>

      {!admin && (
        <p className="m-0 mt-1 text-xs text-[#81867c]">Only the admin can change this house.</p>
      )}

      {removeError && (
        <p
          role="alert"
          className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {removeError}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-6 text-[#52704d]">
          <LoaderCircle aria-label="Loading members" size={22} className="animate-spin" />
        </div>
      ) : result.error ? (
        <p
          role="alert"
          className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {result.error}
        </p>
      ) : (
        <ul aria-label="Household members" className="m-0 mt-2 list-none p-0">
          {result.members.map((member) => (
            <MemberRow key={member.user_id} person={member}>
              <span className="text-xs text-[#81867c]">{roleLabel(member.role)}</span>
              {removeMode && member.role !== 'owner' && confirmingId !== member.user_id && (
                <button
                  type="button"
                  disabled={removingId !== null}
                  onClick={() => {
                    setConfirmingId(member.user_id)
                    setRemoveError('')
                  }}
                  aria-label={`Remove @${member.user_name}`}
                  title="Remove from household"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#f1d3cc] text-[#a33d2c] transition hover:bg-[#fff1ed] disabled:opacity-50"
                >
                  <UserMinus aria-hidden="true" size={15} />
                </button>
              )}
              {confirmingId === member.user_id && (
                <div className="w-full rounded-xl bg-[#fff1ed] px-4 py-3">
                  <p className="m-0 text-sm font-semibold text-[#253b2d]">
                    Remove {member.name || `@${member.user_name}`} from {household.name}?
                  </p>
                  <p className="m-0 mt-1 text-xs text-[#6d6259]">
                    They will no longer see its inventory and shopping list.
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={removingId !== null}
                      onClick={() => handleRemove(member)}
                      className="flex h-10 items-center gap-1.5 rounded-lg bg-[#a33d2c] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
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
                      className="h-10 rounded-lg px-4 text-xs font-medium text-[#536453] transition hover:bg-white disabled:opacity-50"
                    >
                      Keep
                    </button>
                  </div>
                </div>
              )}
            </MemberRow>
          ))}
        </ul>
      )}
    </section>
  )
}

export default HouseholdMembersCard