import { MessageCircle, ThumbsDown, ThumbsUp } from 'lucide-react'
import { EMPTY_REACTIONS } from '../../utils/reactions'

const BUTTONS = [
  {
    reaction: 'like',
    label: 'Like',
    countKey: 'like_count',
    Icon: ThumbsUp,
    activeClass: 'bg-[#edf2e8] text-[#36583b]',
  },
  {
    reaction: 'dislike',
    label: 'Dislike',
    countKey: 'dislike_count',
    Icon: ThumbsDown,
    activeClass: 'bg-[#fff1ed] text-[#a33d2c]',
  },
]

// Like and dislike buttons with their counts. The pressed button is the
// viewer's own reaction; clicking it again takes the reaction back. The
// comments button is there when onOpenComments is given.
function PostReactionBar({
  reactions = EMPTY_REACTIONS,
  pending = false,
  failed = false,
  onReact,
  commentCount = 0,
  onOpenComments,
}) {
  return (
    <div className="mt-3">
      <div className="flex items-center gap-1">
        {BUTTONS.map(({ reaction, label, countKey, Icon, activeClass }) => {
          const active = reactions.my_reaction === reaction
          return (
            <button
              key={reaction}
              type="button"
              aria-pressed={active}
              disabled={pending}
              onClick={() => onReact(reaction)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${
                active ? activeClass : 'text-[#5d6659] hover:bg-[#f1f3ed]'
              }`}
            >
              <Icon
                aria-hidden="true"
                size={17}
                strokeWidth={1.9}
                fill={active ? 'currentColor' : 'none'}
              />
              <span className="sr-only">{label}</span>{' '}
              <span>{reactions[countKey]}</span>
            </button>
          )
        })}
        {onOpenComments && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={onOpenComments}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[#5d6659] transition-colors hover:bg-[#f1f3ed]"
          >
            <MessageCircle aria-hidden="true" size={17} strokeWidth={1.9} />
            <span className="sr-only">Comments</span> <span>{commentCount}</span>
          </button>
        )}
      </div>
      {failed && (
        <p role="alert" className="m-0 mt-1 text-xs text-[#a33d2c]">
          Couldn&apos;t save your reaction. Please try again.
        </p>
      )}
    </div>
  )
}

export default PostReactionBar
