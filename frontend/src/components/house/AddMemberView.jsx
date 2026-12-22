import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, LoaderCircle, X } from 'lucide-react'
import { api } from '../../services/api'
import MemberRow from './MemberRow.jsx'

/**
 * Content of the Invite panel: lists the admin's accepted friends and invites
 * them. Friends who already live in the house are shown but cannot be invited
 * again, matching the backend rule. Open invitations are marked and can be
 * cancelled, also when the invited person is no longer a friend.
 */
function AddMemberView({ household, memberIds }) {
  const [friends, setFriends] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [invitations, setInvitations] = useState([])
  // The person whose invitation is being sent or cancelled.
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let ignore = false
    Promise.all([api.listFriends(), api.listSentInvitations(household.id)])
      .then(([friendList, sent]) => {
        if (ignore) return
        setInvitations(sent)
        setFriends(friendList)
      })
      .catch((err) => {
        if (!ignore) setLoadError(err?.message || 'Could not load your friends.')
      })
    return () => {
      ignore = true
    }
  }, [household.id])

  const handleInvite = async (friend) => {
    setBusyId(friend.id)
    setActionError('')
    try {
      const sent = await api.inviteToHousehold(household.id, friend.id)
      const { user_name, name, surname } = friend
      setInvitations((current) => [
        { id: sent.id, invitee_user_id: friend.id, user_name, name, surname },
        ...current,
      ])
    } catch (err) {
      setActionError(err?.message || 'Could not send the invitation. Please try again.')
    } finally {
      setBusyId(null)
    }
  }

  const handleCancel = async (invitation) => {
    setBusyId(invitation.invitee_user_id)
    setActionError('')
    try {
      await api.cancelInvitation(household.id, invitation.id)
      setInvitations((current) => current.filter((item) => item.id !== invitation.id))
    } catch (err) {
      setActionError(err?.message || 'Could not cancel the invitation. Please try again.')
      // It may have been answered meanwhile, so show how things stand now.
      await api
        .listSentInvitations(household.id)
        .then(setInvitations)
        .catch(() => {})
    } finally {
      setBusyId(null)
    }
  }

  const shownError = loadError || actionError
  const invitationFor = new Map(invitations.map((item) => [item.invitee_user_id, item]))
  const friendIds = new Set(friends?.map((friend) => friend.id))
  const people = [
    ...(friends ?? []),
    ...invitations
      .filter((item) => !friendIds.has(item.invitee_user_id))
      .map((item) => ({ ...item, id: item.invitee_user_id })),
  ]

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

      {people.length > 0 && (
        <ul aria-label="People you can invite" className="m-0 mt-2 list-none p-0">
          {people.map((friend) => {
            const invitation = invitationFor.get(friend.id)
            let action
            if (memberIds.has(friend.id)) {
              action = <span className="text-xs text-[#81867c]">Already a member</span>
            } else if (invitation) {
              action = (
                <div className="flex items-center gap-1">
                  <span className="flex items-center gap-1 text-xs font-semibold text-[#36583b]">
                    <Check aria-hidden="true" size={14} />
                    Invited
                  </span>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => handleCancel(invitation)}
                    aria-label={`Cancel invitation for @${friend.user_name}`}
                    title="Cancel invitation"
                    className="-mr-2 flex h-10 w-10 items-center justify-center rounded-full text-[#777a72] transition hover:bg-[#fff1ed] hover:text-[#a33d2c] disabled:opacity-50"
                  >
                    {busyId === friend.id ? (
                      <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />
                    ) : (
                      <X aria-hidden="true" size={16} />
                    )}
                  </button>
                </div>
              )
            } else {
              action = (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => handleInvite(friend)}
                  aria-label={`Invite @${friend.user_name}`}
                  className="flex min-w-[72px] items-center justify-center gap-1.5 rounded-lg bg-[#253b2d] px-4 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {busyId === friend.id && (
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

      {friends !== null && people.length === 0 && (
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
