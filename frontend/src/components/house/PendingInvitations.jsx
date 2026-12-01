import { useEffect, useState } from 'react'
import { Check, LoaderCircle, MailOpen, X } from 'lucide-react'
import { api } from '../../services/api'

// Joining a house is invitation-only: an owner invites an accepted friend and
// the friend accepts here. The backend only returns invitations that are still pending.
function PendingInvitations({ onJoined }) {
  const [invitations, setInvitations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [respondingId, setRespondingId] = useState(null)

  useEffect(() => {
    let ignore = false
    api
      .listInvitations()
      .then((data) => {
        if (!ignore) setInvitations(data)
      })
      .catch((err) => {
        if (!ignore) setError(err?.message || 'Could not load invitations.')
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [])

  const respond = async (invitation, action) => {
    setRespondingId(invitation.id)
    setError('')
    try {
      if (action === 'accept') {
        const household = await api.acceptInvitation(invitation.id)
        onJoined(household)
      } else {
        await api.declineInvitation(invitation.id)
      }
      setInvitations((current) => current.filter((item) => item.id !== invitation.id))
    } catch (err) {
      setError(err?.message || 'Could not respond to the invitation. Please try again.')
    } finally {
      setRespondingId(null)
    }
  }

  return (
    <section
      aria-labelledby="join-house-title"
      className="rounded-[22px] border border-[#eeefe8] bg-white p-5 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#edf2e8] text-[#36583b]">
          <MailOpen aria-hidden="true" size={19} />
        </span>
        <div>
          <h2 id="join-house-title" className="m-0 text-base font-bold text-[#253b2d]">
            Join a house
          </h2>
          <p className="m-0 text-xs text-[#81867c]">Invitations from your friends.</p>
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

      <div className="mt-4" aria-live="polite">
        {loading ? (
          <div className="flex justify-center py-6 text-[#52704d]">
            <LoaderCircle aria-label="Loading invitations" size={22} className="animate-spin" />
          </div>
        ) : invitations.length > 0 ? (
          <ul className="m-0 list-none space-y-2 p-0">
            {invitations.map((invitation) => (
              <li
                key={invitation.id}
                aria-label={invitation.household_name}
                className="flex items-center gap-3 rounded-2xl border border-[#eeefe8] p-3"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#edf2e8] font-bold text-[#456346]">
                  {invitation.household_name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm font-semibold text-[#2e4433]">
                    {invitation.household_name}
                  </p>
                  <p className="m-0 mt-0.5 truncate text-xs text-[#81867c]">
                    Invited by @{invitation.invited_by_user_name}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={respondingId !== null}
                  onClick={() => respond(invitation, 'accept')}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#edf2e8] text-[#36583b] transition hover:bg-[#dfe9d7] disabled:opacity-50"
                  aria-label="Accept"
                  title="Accept"
                >
                  {respondingId === invitation.id ? (
                    <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />
                  ) : (
                    <Check aria-hidden="true" size={19} />
                  )}
                </button>
                <button
                  type="button"
                  disabled={respondingId !== null}
                  onClick={() => respond(invitation, 'decline')}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#777a72] transition hover:bg-[#f3f4ee] disabled:opacity-50"
                  aria-label="Decline"
                  title="Decline"
                >
                  <X aria-hidden="true" size={18} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          !error && (
            <div className="py-5 text-center">
              <p className="m-0 text-sm font-medium text-[#536453]">No pending invitations.</p>
              <p className="m-0 mt-1 text-xs text-[#81867c]">
                Ask a friend who owns a house to invite you.
              </p>
            </div>
          )
        )}
      </div>
    </section>
  )
}

export default PendingInvitations
