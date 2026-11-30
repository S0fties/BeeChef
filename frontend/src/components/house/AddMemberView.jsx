import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, LoaderCircle } from 'lucide-react'
import { api } from '../../services/api'
import MemberRow from './MemberRow.jsx'

/**
 * "Add member" step of the edit dialog: lists the admin's accepted friends and
 * invites them. Friends who already live in the house are shown but cannot be
 * invited again, matching the backend rule.
 */
function AddMemberView({ household, memberIds }) {
  const [friends, setFriends] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [invitingId, setInvitingId] = useState(null)
  const [invitedIds, setInvitedIds] = useState(() => new Set())
  const [inviteError, setInviteError] = useState('')

  useEffect(() => {
    let ignore = false
    api
      .listFriends()
      .then((data) => {
        if (!ignore) setFriends(data)
      })
      .catch((err) => {
        if (!ignore) setLoadError(err?.message || 'Could not load your friends.')
      })
    return () => {
      ignore = true
    }
  }, [])

  const handleInvite = async (friend) => {
    setInvitingId(friend.id)
    setInviteError('')
    try {
      await api.inviteToHousehold(household.id, friend.id)
      setInvitedIds((current) => new Set(current).add(friend.id))
    } catch (err) {
      setInviteError(err?.message || 'Could not send the invitation. Please try again.')
    } finally {
      setInvitingId(null)
    }
  }

  const shownError = loadError || inviteError

  return (
    <div>
      <p className="m-0 text-xs text-[#81867c]">Accepted friends / {household.name}</p>

      {shownError && (
        <p
          role="alert"
          className="mb-0 mt-3 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {shownError}
        </p>
      )}

      {friends === null && !loadError && (
        <div className="flex justify-center py-8 text-[#52704d]">
          <LoaderCircle aria-label="Loading friends" size={22} className="animate-spin" />
        </div>
      )}

      {friends?.length > 0 && (
        <ul aria-label="Accepted friends" className="m-0 mt-2 list-none p-0">
          {friends.map((friend) => {
            let action
            if (memberIds.has(friend.id)) {
              action = <span className="text-xs text-[#81867c]">Already a member</span>
            } else if (invitedIds.has(friend.id)) {
              action = (
                <span className="flex items-center gap-1 text-xs font-semibold text-[#36583b]">
                  <Check aria-hidden="true" size={14} />
                  Invited
                </span>
              )
            } else {
              action = (
                <button
                  type="button"
                  disabled={invitingId !== null}
                  onClick={() => handleInvite(friend)}
                  aria-label={`Invite @${friend.user_name}`}
                  className="flex min-w-[72px] items-center justify-center gap-1.5 rounded-lg bg-[#253b2d] px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {invitingId === friend.id && (
                    <LoaderCircle aria-hidden="true" size={13} className="animate-spin" />
                  )}
                  Invite
                </button>
              )
            }
            return (
              <MemberRow key={friend.id} person={friend}>
                {action}
              </MemberRow>
            )
          })}
        </ul>
      )}

      {friends?.length === 0 && (
        <div className="py-8 text-center">
          <p className="m-0 text-sm font-medium text-[#536453]">
            You have no friends to invite yet.
          </p>
          <Link
            to="/social"
            className="mt-2 inline-block text-xs font-semibold text-[#36583b] hover:underline"
          >
            Find friends
          </Link>
        </div>
      )}
    </div>
  )
}

export default AddMemberView
