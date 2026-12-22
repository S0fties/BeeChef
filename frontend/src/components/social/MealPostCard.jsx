import { useCallback, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { RecipeCard } from '../recipes'
import CommentsSheet from './CommentsSheet.jsx'
import SocialAvatar from './SocialAvatar.jsx'
import PhotoCarousel from './PhotoCarousel.jsx'
import PostReactionBar from './PostReactionBar.jsx'
import { useAuthorizedImages } from '../../hooks/useAuthorizedImages'
import { useNearScreen } from '../../hooks/useNearScreen'
import { toSharedRecipeCardData } from '../../utils/sharedRecipeCard'
import { formatTimeAgo } from '../../utils/timeAgo'

function MealPostCard({
  post,
  isOwn = false,
  onEdit,
  onDelete,
  onReact,
  reactionPending = false,
  reactionFailed = false,
  onCommentCountChange,
}) {
  const { author, recipe } = post
  const fullName = [author.name, author.surname].filter(Boolean).join(' ')
  // Photos further down the feed wait until the reader gets close to them.
  const [cardRef, isNear] = useNearScreen()
  const photos = useAuthorizedImages(post.image_urls, isNear)
  // The card cover is only ever the recipe's own photo; post photos stay in
  // the gallery, and a recipe without a photo keeps the card's placeholder.
  const [recipeCover] = useAuthorizedImages(
    recipe.photo_url ? [recipe.photo_url] : [],
    isNear,
  )

  const [commentsOpen, setCommentsOpen] = useState(false)
  const closeComments = useCallback(() => setCommentsOpen(false), [])

  // Double tapping a photo only ever likes, as in most photo apps; it never
  // takes a like back.
  const likeFromPhoto = () => {
    if (onReact && post.reactions?.my_reaction !== 'like') onReact(post, 'like')
  }

  return (
    <article
      ref={cardRef}
      aria-label={recipe.title}
      className="border-b border-[#e9e9df] py-5"
    >
      <header className="flex items-center gap-3">
        <SocialAvatar person={author} className="h-10 w-10" />
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-sm font-semibold text-[#2e4433]">
            {fullName || author.user_name}
          </p>
          <p className="m-0 truncate text-xs text-[#81867c]">@{author.user_name}</p>
        </div>
        <time
          dateTime={post.created_at}
          title={new Date(post.created_at).toLocaleString()}
          className="shrink-0 text-xs text-[#81867c]"
        >
          {formatTimeAgo(post.created_at)}
        </time>
        {isOwn && (onEdit || onDelete) && (
          <div className="flex shrink-0 items-center gap-1">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(post)}
                aria-label="Edit post"
                title="Edit post"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6f786b] transition hover:bg-[#edf2e8] hover:text-[#2e4433] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]"
              >
                <Pencil aria-hidden="true" size={15} />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(post)}
                aria-label="Delete post"
                title="Delete post"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#8b6a64] transition hover:bg-[#fff1ed] hover:text-[#a33d2c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a33d2c]"
              >
                <Trash2 aria-hidden="true" size={15} />
              </button>
            )}
          </div>
        )}
      </header>

      {photos.length > 0 && (
        <PhotoCarousel photos={photos} keys={post.image_urls} onDoubleTap={likeFromPhoto} />
      )}

      {post.description && (
        <p className="m-0 mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-[#4e5e4d]">
          {post.description}
        </p>
      )}

      {/* Read-only in the feed: no favorite, fork or edit actions here. */}
      <RecipeCard
        className="mt-3"
        recipe={toSharedRecipeCardData(recipe, recipeCover?.src)}
        expandMode="modal"
        hideEmptyCover={!recipe.photo_url}
      />

      {onReact && (
        <PostReactionBar
          reactions={post.reactions}
          pending={reactionPending}
          failed={reactionFailed}
          onReact={(reaction) => onReact(post, reaction)}
          commentCount={post.comment_count}
          onOpenComments={onCommentCountChange ? () => setCommentsOpen(true) : undefined}
        />
      )}

      {commentsOpen && (
        <CommentsSheet
          postId={post.id}
          onCountChange={(change) => onCommentCountChange(post.id, change)}
          onClose={closeComments}
        />
      )}
    </article>
  )
}

export default MealPostCard
