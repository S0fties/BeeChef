import { LoaderCircle, Soup } from 'lucide-react'
import MealPostCard from './MealPostCard.jsx'
import { canLoadNearEnd, useLoadNearEnd } from '../../hooks/useLoadNearEnd'

// A list of meal posts with its loading, empty and error states. Both the
// Global and the Friends Feed use it; only the empty state differs.
function MealFeed({
  posts,
  loading,
  error,
  hasMore,
  loadingMore,
  loadMoreError,
  // True on the My posts page: every post is the viewer's own and can be edited.
  ownPosts = false,
  emptyTitle = 'No meals shared yet',
  emptyText = 'Meals published by BeeChef cooks will show up here.',
  emptyAction = null,
  onRetry,
  onLoadMore,
  onEditPost,
  onDeletePost,
  onReact,
  pendingReactionIds = null,
  failedReactionPostId = null,
  onCommentCountChange,
}) {
  const showsPosts = !loading && !error && posts.length > 0
  const endRef = useLoadNearEnd(
    onLoadMore,
    showsPosts && hasMore && !loadingMore && !loadMoreError,
  )
  // Older posts load by themselves while scrolling. The button is for browsers
  // that can't do that, and for trying again after a failure.
  const showLoadMoreButton = !canLoadNearEnd() || Boolean(loadMoreError)

  if (loading) {
    return (
      <div className="flex justify-center py-12 text-[#52704d]">
        <LoaderCircle aria-label="Loading feed" size={22} className="animate-spin" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="py-10 text-center">
        <p
          role="alert"
          className="m-0 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {error}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-xl border border-[#d8dfd2] bg-white px-4 py-2 text-sm font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8]"
        >
          Try again
        </button>
      </div>
    )
  }

  if (posts.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#edf2e8] text-[#456346]">
          <Soup aria-hidden="true" size={26} />
        </div>
        <p className="m-0 mt-4 text-sm font-semibold text-[#2e4433]">{emptyTitle}</p>
        <p className="m-0 mt-1 text-sm text-[#777a72]">{emptyText}</p>
        {emptyAction && (
          <button
            type="button"
            onClick={emptyAction.onClick}
            className="mt-4 rounded-xl border border-[#d8dfd2] bg-white px-4 py-2 text-sm font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8]"
          >
            {emptyAction.label}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="pb-6">
      <p className="m-0 pt-4 text-xs font-medium text-[#81867c]">Latest posts</p>
      {posts.map((post) => (
        <MealPostCard
          key={post.id}
          post={post}
          isOwn={ownPosts}
          onEdit={onEditPost}
          onDelete={onDeletePost}
          onReact={onReact}
          reactionPending={pendingReactionIds?.has(post.id) ?? false}
          reactionFailed={failedReactionPostId === post.id}
          onCommentCountChange={onCommentCountChange}
        />
      ))}

      {loadMoreError && (
        <p
          role="alert"
          className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
        >
          {loadMoreError}
        </p>
      )}

      {hasMore && !showLoadMoreButton && (
        <div ref={endRef} className="flex min-h-14 items-center justify-center text-[#52704d]">
          {loadingMore && (
            <span role="status" aria-label="Loading more posts">
              <LoaderCircle aria-hidden="true" size={22} className="animate-spin" />
            </span>
          )}
        </div>
      )}

      {hasMore && showLoadMoreButton && (
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="flex items-center gap-2 rounded-xl border border-[#d8dfd2] bg-white px-4 py-2 text-sm font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8] disabled:cursor-wait disabled:opacity-60"
          >
            {loadingMore && (
              <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />
            )}
            {loadingMore ? 'Loading...' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}

export default MealFeed
