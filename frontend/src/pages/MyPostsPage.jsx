import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import DeleteMealPostDialog from '../components/social/DeleteMealPostDialog.jsx'
import EditMealPostDialog from '../components/social/EditMealPostDialog.jsx'
import MealFeed from '../components/social/MealFeed.jsx'
import ProfileSheetProvider from '../components/social/ProfileSheetProvider.jsx'
import PublishMealDialog from '../components/social/PublishMealDialog.jsx'
import ShareMealPrompt from '../components/social/ShareMealPrompt.jsx'
import { useMealFeed } from '../hooks/useMealFeed'
import { usePostReactions } from '../hooks/usePostReactions'
import { api } from '../services/api'

const PUBLISHED_MESSAGE = 'Your meal was published.'
const UPDATED_MESSAGE = 'Your post was updated.'
const DELETED_MESSAGE = 'Your post was deleted.'
const DELETE_POST_ERROR = 'Could not delete the post. Please try again.'
const MESSAGE_MS = 4000

// Stable page loader for useMealFeed; looks up `api` at call time so tests can mock it.
const loadMyPage = (...args) => api.listMyMealPosts(...args)

// The user's own posts. They are kept out of the Global and Friends Feeds,
// so this is where they are seen, edited and deleted. For now it is only
// reachable from the Shares count on the profile.
function MyPostsPage() {
  const feed = useMealFeed(loadMyPage)
  const { addPublishedPost, updatePost, removePost, updateReactions } = feed
  const postReactions = usePostReactions(updateReactions)
  const [isPublishOpen, setIsPublishOpen] = useState(false)
  const [editingPost, setEditingPost] = useState(null)
  const [deletingPost, setDeletingPost] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!message) return undefined
    const timer = setTimeout(() => setMessage(''), MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [message])

  const openPublish = () => {
    setMessage('')
    setIsPublishOpen(true)
  }

  const closePublish = useCallback(() => setIsPublishOpen(false), [])

  const handlePublished = useCallback(
    (post) => {
      setIsPublishOpen(false)
      addPublishedPost(post)
      setMessage(PUBLISHED_MESSAGE)
    },
    [addPublishedPost],
  )

  const closeEdit = useCallback(() => setEditingPost(null), [])

  const handleUpdated = useCallback(
    (post) => {
      setEditingPost(null)
      updatePost(post)
      setMessage(UPDATED_MESSAGE)
    },
    [updatePost],
  )

  const openDelete = useCallback((post) => {
    setDeleteError('')
    setDeletingPost(post)
  }, [])

  const closeDelete = useCallback(() => {
    setDeleteError('')
    setDeletingPost(null)
  }, [])

  const handleConfirmDelete = async () => {
    if (!deletingPost || deleting) return
    setDeleteError('')
    setDeleting(true)
    try {
      await api.deleteMealPost(deletingPost.id)
      removePost(deletingPost.id)
      setDeletingPost(null)
      setMessage(DELETED_MESSAGE)
    } catch (requestError) {
      setDeleteError(requestError?.message || DELETE_POST_ERROR)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <ProfileSheetProvider>
      <section className="mx-auto w-full max-w-[630px]">
        <div>
          <Link
            to="/profile"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#36583b] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to profile
          </Link>
          <h1 className="m-0 text-[clamp(28px,5vw,40px)] font-bold tracking-[-1.2px] text-[#253b2d]">
            My posts
          </h1>
        </div>

        <ShareMealPrompt onShare={openPublish} />
        {message && (
          <p
            role="status"
            className="mb-0 mt-3 rounded-xl bg-[#eff5eb] px-4 py-3 text-sm text-[#36583b]"
          >
            {message}
          </p>
        )}

        <MealFeed
          posts={feed.posts}
          loading={feed.loading}
          error={feed.error}
          hasMore={feed.hasMore}
          loadingMore={feed.loadingMore}
          loadMoreError={feed.loadMoreError}
          ownPosts
          emptyTitle="You haven't shared any meals yet"
          emptyText="Meals you share will show up here."
          emptyAction={{ label: 'Share a meal', onClick: openPublish }}
          onRetry={feed.reload}
          onLoadMore={feed.loadMore}
          onEditPost={setEditingPost}
          onDeletePost={openDelete}
          onReact={postReactions.react}
          pendingReactionIds={postReactions.pendingIds}
          failedReactionPostId={postReactions.failedPostId}
          onCommentCountChange={feed.changeCommentCount}
        />

        {isPublishOpen && (
          <PublishMealDialog onClose={closePublish} onPublished={handlePublished} />
        )}

        {editingPost && (
          <EditMealPostDialog post={editingPost} onClose={closeEdit} onUpdated={handleUpdated} />
        )}

        {deletingPost && (
          <DeleteMealPostDialog
            post={deletingPost}
            deleting={deleting}
            error={deleteError}
            onCancel={closeDelete}
            onConfirm={handleConfirmDelete}
          />
        )}
      </section>
    </ProfileSheetProvider>
  )
}

export default MyPostsPage
