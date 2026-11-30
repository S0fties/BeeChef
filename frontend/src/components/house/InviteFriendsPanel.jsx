import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, LoaderCircle, UserPlus } from 'lucide-react'
import { api } from '../../services/api'

/**
 * Owner-only panel for inviting accepted friends to the selected house.
 * memberIds is null while the member list is still loading, so friends who
 * already live here never flash up as invitable.
 */
function InviteFriendsPanel({ household, memberIds }) {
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

  const loading = !loadError && (friends === null || memberIds === null)
  const invitable = loading || loadError
    ? []
    : friends.filter((friend) => !memberIds.has(friend.id))

  let emptyMessage = null
  if (!loading && !loadError && invitable.length === 0) {
    emptyMessage = friends.length === 0
      ? 'You have no friends to invite yet.'
      : 'All your friends are already in this house.'
  }

  const shownError = loadError || inviteError

  return (
    <section
      aria-labelledby="invite-friends-title"
      className="rounded-[22px] border border-[#eeefe8] bg-white p-5 shadow-sm"
    >
      <div className="flex items-center gap-2">
        <UserPlus aria-hidden="true" size={18} className="text-[#36583b]" />
        <h3 id="invite-friends-title" className="m-0 text-base font-bold text-[#253b2d]">
          Invite friends
        </h3>
      </div>
      <p className="m-0 mt-1 text-xs text-[#81867c]">
        Only accepted friends can be invited. They join once they accept.
      </p>

      {shownError && (
        <p
          role="alert"
          className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {shownError}
        </p>
      )}

      {loading && (
        <div className="flex justify-center py-6 text-[#52704d]">
          <LoaderCircle aria-label="Loading friends" size={22} className="animate-spin" />
        </div>
      )}

      {invitable.length > 0 && (
        <ul className="m-0 mt-3 list-none space-y-2 p-0" aria-live="polite">
          {invitable.map((friend) => {
            const invited = invitedIds.has(friend.id)
            return (
              <li
                key={friend.id}
                aria-label={`@${friend.user_name}`}
                className="flex items-center gap-3 rounded-2xl border border-[#eeefe8] p-3"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#edf2e8] font-bold text-[#456346]">
                  {(friend.name || friend.user_name).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm font-semibold text-[#2e4433]">
                    {friend.name} {friend.surname}
                  </p>
                  <p className="m-0 mt-0.5 truncate text-xs text-[#81867c]">
                    @{friend.user_name}
                  </p>
                </div>
                {invited ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-[#36583b]">
                    <Check aria-hidden="true" size={15} />
                    Invited
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={invitingId !== null}
                    onClick={() => handleInvite(friend)}
                    className="flex items-center gap-1.5 rounded-xl bg-[#edf2e8] px-3 py-2 text-xs font-semibold text-[#36583b] transition hover:bg-[#dfe9d7] disabled:opacity-50"
                    aria-label={`Invite @${friend.user_name}`}
                  >
                    {invitingId === friend.id ? (
                      <LoaderCircle aria-hidden="true" size={14} className="animate-spin" />
                    ) : (
                      <UserPlus aria-hidden="true" size={14} />
                    )}
                    Invite
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {emptyMessage && (
        <div className="py-5 text-center">
          <p className="m-0 text-sm font-medium text-[#536453]">{emptyMessage}</p>
          {friends.length === 0 && (
            <Link
              to="/social"
              className="mt-2 inline-block text-xs font-semibold text-[#36583b] hover:underline"
            >
              Find friends
            </Link>
          )}
        </div>
      )}
    </section>
  )
}

export default InviteFriendsPanel
