import { useEffect, useState } from 'react'
import { LoaderCircle, Users } from 'lucide-react'
import { api } from '../../services/api'
import MemberRow from './MemberRow.jsx'
import { isAdmin, roleLabel } from './householdRoles.js'

const memberCount = (count) => `${count} ${count === 1 ? 'member' : 'members'}`

/**
 * Read-only member list of the active house. Changes happen in the edit
 * dialog; bumping refreshKey makes this card fetch the list again.
 */
function HouseholdMembersCard({ household, refreshKey = 0 }) {
  const requestKey = `${household.id}:${refreshKey}`
  // The loaded result remembers which request it answers, so a stale list is
  // never shown for another house while the new one is loading.
  const [result, setResult] = useState({ key: null, members: [], error: '' })

  useEffect(() => {
    let ignore = false
    api
      .listHouseholdMembers(household.id)
      .then((members) => {
        if (!ignore) setResult({ key: requestKey, members, error: '' })
      })
      .catch((err) => {
        if (ignore) return
        setResult({
          key: requestKey,
          members: [],
          error: err?.message || 'Could not load the members.',
        })
      })
    return () => {
      ignore = true
    }
  }, [household.id, requestKey])

  const loading = result.key !== requestKey

  return (
    <section
      aria-labelledby="household-members-title"
      className="rounded-[22px] border border-[#eeefe8] bg-white p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users aria-hidden="true" size={18} className="text-[#36583b]" />
          <h2 id="household-members-title" className="m-0 text-base font-bold text-[#253b2d]">
            Members
          </h2>
        </div>
        {!loading && !result.error && (
          <span className="text-xs text-[#81867c]">{memberCount(result.members.length)}</span>
        )}
      </div>
      <p className="m-0 mt-1 text-xs text-[#81867c]">
        {isAdmin(household)
          ? 'Use the pencil icon to rename the house or manage members.'
          : 'Only the admin can change this house.'}
      </p>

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
            </MemberRow>
          ))}
        </ul>
      )}
    </section>
  )
}

export default HouseholdMembersCard
