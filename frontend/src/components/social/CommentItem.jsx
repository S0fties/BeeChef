import { useState } from 'react'
import { LoaderCircle, Trash2 } from 'lucide-react'
import ProfileLink from './ProfileLink.jsx'
import SocialAvatar from './SocialAvatar.jsx'
import { fullNameOf } from '../../utils/fullName'
import { formatTimeAgo } from '../../utils/timeAgo'

function CommentItem({ comment, deleting, onDelete }) {
  const [confirming, setConfirming] = useState(false)
  const { author } = comment

  return (
    <li className="flex gap-3 py-3">
      {/* The name next to it is the same link; one is enough for keyboards and screen readers. */}
      <ProfileLink person={author} className="self-start" tabIndex={-1} aria-hidden="true">
        <SocialAvatar person={author} className="h-9 w-9" />
      </ProfileLink>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <ProfileLink
            person={author}
            className="min-w-0 truncate text-sm font-semibold text-[#2e4433]"
          >
            {fullNameOf(author)}
          </ProfileLink>
          <time
            dateTime={comment.created_at}
            title={new Date(comment.created_at).toLocaleString()}
            className="shrink-0 text-xs text-[#81867c]"
          >
            {formatTimeAgo(comment.created_at)}
          </time>
        </div>
        <p className="m-0 mt-0.5 whitespace-pre-line break-words text-sm leading-relaxed text-[#4e5e4d]">
          {comment.body}
        </p>
        {confirming && (
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => onDelete(comment.id)}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#a33d2c] px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {deleting && <LoaderCircle aria-hidden="true" size={13} className="animate-spin" />}
              Yes, delete
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirming(false)}
              className="h-9 rounded-lg px-3 text-xs font-medium text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
            >
              Keep
            </button>
          </div>
        )}
      </div>
      {comment.can_delete && !confirming && (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label="Delete comment"
          title="Delete comment"
          className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#8b9086] transition hover:bg-[#fff1ed] hover:text-[#a33d2c] focus-visible:outline-2 focus-visible:outline-[#a33d2c]"
        >
          <Trash2 aria-hidden="true" size={15} />
        </button>
      )}
    </li>
  )
}

export default CommentItem
