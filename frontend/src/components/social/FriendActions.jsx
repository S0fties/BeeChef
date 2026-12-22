import { Check, Clock, UserRoundPlus } from 'lucide-react'

const primary =
  'inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#36583b] px-5 text-sm font-semibold text-white transition hover:bg-[#29472f] disabled:cursor-wait disabled:opacity-60'
const secondary =
  'inline-flex h-11 items-center justify-center rounded-2xl px-4 text-sm font-semibold text-[#536453] transition hover:bg-[#f3f4ee] disabled:cursor-wait disabled:opacity-60'
const label =
  'inline-flex h-11 items-center gap-2 rounded-2xl bg-[#edf2e8] px-4 text-sm font-semibold text-[#456346]'

// The friendship part of a profile: what the viewer can do depends on how the
// two are connected.
function FriendActions({ status, saving, onAdd, onCancel, onAccept, onDecline }) {
  if (status === 'self') {
    return <p className="m-0 text-sm text-[#777a72]">This is your profile</p>
  }
  if (status === 'friends') {
    return (
      <span className={label}>
        <Check aria-hidden="true" size={16} />
        <span>Friends</span>
      </span>
    )
  }
  if (status === 'request_sent') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className={label}>
          <Clock aria-hidden="true" size={16} />
          <span>Request sent</span>
        </span>
        <button type="button" disabled={saving} onClick={onCancel} className={secondary}>
          Cancel request
        </button>
      </div>
    )
  }
  if (status === 'request_received') {
    return (
      <div>
        <p className="m-0 mb-2 text-sm text-[#5f665c]">Sent you a friend request</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={saving} onClick={onAccept} className={primary}>
            Accept
          </button>
          <button type="button" disabled={saving} onClick={onDecline} className={secondary}>
            Decline
          </button>
        </div>
      </div>
    )
  }
  return (
    <button type="button" disabled={saving} onClick={onAdd} className={primary}>
      <UserRoundPlus aria-hidden="true" size={17} />
      Add friend
    </button>
  )
}

export default FriendActions
