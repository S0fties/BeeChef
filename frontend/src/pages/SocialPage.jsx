import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, UsersRound } from 'lucide-react'
import AddFriendDialog from '../components/social/AddFriendDialog.jsx'
import DeleteMealPostDialog from '../components/social/DeleteMealPostDialog.jsx'
import EditMealPostDialog from '../components/social/EditMealPostDialog.jsx'
import FriendsPanel from '../components/social/FriendsPanel.jsx'
import FriendRequestsDialog from '../components/social/FriendRequestsDialog.jsx'
import GlobalFeed from '../components/social/GlobalFeed.jsx'
import PublishMealDialog from '../components/social/PublishMealDialog.jsx'
import { useAuth } from '../context/AuthContext'
import { useGlobalFeed } from '../hooks/useGlobalFeed'
import { api } from '../services/api'

const PUBLISHED_MESSAGE = 'Your meal was published.'
const UPDATED_MESSAGE = 'Your post was updated.'
const DELETED_MESSAGE = 'Your post was deleted.'
const DELETE_POST_ERROR = 'Could not delete the post. Please try again.'
const PUBLISHED_MESSAGE_MS = 4000

const feeds = [
  { id: 'global', label: 'Global' },
  { id: 'friends', label: 'Friends' },
]

function SocialPage({ initialFriendsOpen = false, onCloseFriends }) {
  const auth = useAuth()
  const currentUserId = auth?.user?.id ?? null
  const [activeFeed, setActiveFeed] = useState('global')
  const globalFeed = useGlobalFeed()
  const { addPublishedPost, updatePost, removePost } = globalFeed
  const [isPublishOpen, setIsPublishOpen] = useState(false)
  const [editingPost, setEditingPost] = useState(null)
  const [deletingPost, setDeletingPost] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [publishedMessage, setPublishedMessage] = useState('')
  const [isFriendsListOpen, setIsFriendsListOpen] = useState(initialFriendsOpen)
  const [isAddFriendOpen, setIsAddFriendOpen] = useState(false)
  const [isRequestsOpen, setIsRequestsOpen] = useState(false)
  const [username, setUsername] = useState('')
  const [results, setResults] = useState([])
  const [receivedRequests, setReceivedRequests] = useState([])
  const [sentRequests, setSentRequests] = useState([])
  const [friends, setFriends] = useState([])
  const [sentUserIds, setSentUserIds] = useState(() => new Set())
  const [isSearching, setIsSearching] = useState(false)
  const [sendingUserId, setSendingUserId] = useState(null)
  const [respondingRequestId, setRespondingRequestId] = useState(null)
  const [removingFriendId, setRemovingFriendId] = useState(null)
  const [cancellingRequestId, setCancellingRequestId] = useState(null)
  const [activeRequestsTab, setActiveRequestsTab] = useState('received')
  const [requestsLoading, setRequestsLoading] = useState(true)
  const [friendsLoading, setFriendsLoading] = useState(initialFriendsOpen)
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [requestsError, setRequestsError] = useState('')
  const [sentRequestsError, setSentRequestsError] = useState('')
  const [friendsError, setFriendsError] = useState('')
  const requestsLoadId = useRef(0)

  useEffect(() => {
    let active = true
    const loadId = ++requestsLoadId.current
    api.listFriendRequests()
      .then((requests) => {
        if (active && requestsLoadId.current === loadId) {
          setReceivedRequests(requests)
        }
      })
      .catch((requestError) => {
        if (active && requestsLoadId.current === loadId) {
          setRequestsError(
            requestError?.message || 'Could not load friend requests.',
          )
        }
      })
      .finally(() => {
        if (active && requestsLoadId.current === loadId) {
          setRequestsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isFriendsListOpen) return undefined

    let active = true
    api.listFriends()
      .then((items) => {
        if (active) setFriends(items)
      })
      .catch((requestError) => {
        if (active) {
          setFriendsError(requestError?.message || 'Could not load friends.')
        }
      })
      .finally(() => {
        if (active) setFriendsLoading(false)
      })

    return () => {
      active = false
    }
  }, [isFriendsListOpen])

  useEffect(() => {
    if (!isFriendsListOpen && !isAddFriendOpen && !isRequestsOpen) {
      return undefined
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (initialFriendsOpen && isFriendsListOpen && !isAddFriendOpen && !isRequestsOpen && onCloseFriends) {
          onCloseFriends()
          return
        }
        setIsFriendsListOpen(false)
        setIsAddFriendOpen(false)
        setIsRequestsOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [initialFriendsOpen, isFriendsListOpen, isAddFriendOpen, isRequestsOpen, onCloseFriends])

  useEffect(() => {
    if (!publishedMessage) return undefined
    const timer = setTimeout(() => setPublishedMessage(''), PUBLISHED_MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [publishedMessage])

  const openPublish = () => {
    setPublishedMessage('')
    setIsPublishOpen(true)
  }

  const closePublish = useCallback(() => setIsPublishOpen(false), [])

  const handlePublished = useCallback(
    (post) => {
      setIsPublishOpen(false)
      addPublishedPost(post)
      setPublishedMessage(PUBLISHED_MESSAGE)
    },
    [addPublishedPost],
  )

  const closeEdit = useCallback(() => setEditingPost(null), [])

  const handleUpdated = useCallback(
    (post) => {
      setEditingPost(null)
      updatePost(post)
      setPublishedMessage(UPDATED_MESSAGE)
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
      setPublishedMessage(DELETED_MESSAGE)
    } catch (requestError) {
      setDeleteError(requestError?.message || DELETE_POST_ERROR)
    } finally {
      setDeleting(false)
    }
  }

  const resetAddFriend = () => {
    setIsAddFriendOpen(false)
    setUsername('')
    setResults([])
    setHasSearched(false)
    setError('')
    setSuccess('')
  }

  const closeRequests = () => {
    setIsRequestsOpen(false)
    setRequestsError('')
    setSentRequestsError('')
  }

  const openFriendsList = () => {
    setFriendsLoading(true)
    setFriendsError('')
    setIsFriendsListOpen(true)
  }

  const openRequests = () => {
    const loadId = ++requestsLoadId.current
    setIsRequestsOpen(true)
    setRequestsLoading(true)
    setRequestsError('')
    setSentRequestsError('')

    Promise.all([
      api.listFriendRequests()
        .then((requests) => {
          if (requestsLoadId.current === loadId) setReceivedRequests(requests)
        })
        .catch((requestError) => {
          if (requestsLoadId.current === loadId) {
            setRequestsError(
              requestError?.message || 'Could not load friend requests.',
            )
          }
        }),
      api.listSentFriendRequests()
        .then((requests) => {
          if (requestsLoadId.current === loadId) setSentRequests(requests)
        })
        .catch((requestError) => {
          if (requestsLoadId.current === loadId) {
            setSentRequestsError(
              requestError?.message || 'Could not load sent requests.',
            )
          }
        }),
    ]).finally(() => {
      if (requestsLoadId.current === loadId) setRequestsLoading(false)
    })
  }

  const handleSearch = async (event) => {
    event.preventDefault()
    const query = username.trim()
    if (!query) {
      setError('Enter a username to search.')
      return
    }

    setError('')
    setSuccess('')
    setIsSearching(true)
    setHasSearched(true)
    setResults([])
    try {
      setResults(await api.searchUsers(query))
    } catch (requestError) {
      setError(requestError?.message || 'Could not search users. Please try again.')
    } finally {
      setIsSearching(false)
    }
  }

  const handleSendRequest = async (user) => {
    setError('')
    setSuccess('')
    setSendingUserId(user.id)
    try {
      await api.sendFriendRequest(user.id)
      setSentUserIds((previous) => new Set(previous).add(user.id))
      setSuccess(`Friend request sent to @${user.user_name}.`)
    } catch (requestError) {
      setError(requestError?.message || 'Could not send the friend request.')
    } finally {
      setSendingUserId(null)
    }
  }

  const handleRemoveFriend = async (friend) => {
    setFriendsError('')
    setRemovingFriendId(friend.id)
    try {
      await api.removeFriend(friend.id)
      setFriends((previous) =>
        previous.filter((item) => item.id !== friend.id),
      )
    } catch (requestError) {
      setFriendsError(
        requestError?.message || 'Could not remove this friend.',
      )
    } finally {
      setRemovingFriendId(null)
    }
  }

  const cancelSentRequest = async (request) => {
    setSentRequestsError('')
    setCancellingRequestId(request.id)
    try {
      await api.cancelFriendRequest(request.id)
      setSentRequests((previous) =>
        previous.filter((item) => item.id !== request.id),
      )
    } catch (requestError) {
      setSentRequestsError(
        requestError?.message || 'Could not cancel the friend request.',
      )
    } finally {
      setCancellingRequestId(null)
    }
  }

  const respondToRequest = async (request, action) => {
    setRequestsError('')
    setRespondingRequestId(request.id)
    try {
      if (action === 'accept') {
        await api.acceptFriendRequest(request.id)
        setFriends((previous) => {
          if (previous.some((friend) => friend.id === request.user_id)) {
            return previous
          }
          return [
            ...previous,
            {
              id: request.user_id,
              user_name: request.user_name,
              name: request.name,
              surname: request.surname,
            },
          ].sort((first, second) =>
            first.user_name.localeCompare(second.user_name),
          )
        })
      } else {
        await api.declineFriendRequest(request.id)
      }
      setReceivedRequests((previous) =>
        previous.filter((item) => item.id !== request.id),
      )
    } catch (requestError) {
      setRequestsError(
        requestError?.message || 'Could not update the friend request.',
      )
    } finally {
      setRespondingRequestId(null)
    }
  }

  return (
    <section className="mx-auto w-full max-w-[630px]">
      <div className="sticky top-0 z-20 -mx-6 -mt-12 flex h-14 items-stretch justify-between border-b border-[#e9e9df] bg-white/95 px-2 backdrop-blur-xl max-[520px]:-mx-4 max-[520px]:-mt-8">
        <div className="flex flex-1 items-stretch" role="tablist" aria-label="Social feed">
          {feeds.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeFeed === id}
              onClick={() => setActiveFeed(id)}
              className={`relative flex min-w-0 flex-1 items-center justify-center px-4 text-sm font-semibold transition-colors ${
                activeFeed === id
                  ? 'text-[#253b2d]'
                  : 'text-[#92958b] hover:text-[#4e5e4d]'
              }`}
            >
              {label}
              {activeFeed === id && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-8 bottom-0 h-[3px] rounded-full bg-[#36583b]"
                />
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={openFriendsList}
          className="my-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#36583b] transition hover:bg-[#f1f3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]"
          aria-label="My friends"
        >
          <UsersRound aria-hidden="true" size={21} strokeWidth={1.9} />
        </button>
      </div>

      <div
        className="min-h-[calc(100dvh-190px)]"
        role="tabpanel"
        aria-label={`${activeFeed} feed`}
      >
        {activeFeed === 'global' && (
          <>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#e4e8de] bg-white px-4 py-3">
              <p className="m-0 text-sm text-[#74796e]">What did you cook today?</p>
              <button
                type="button"
                onClick={openPublish}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#36583b] px-4 text-sm font-semibold text-white transition hover:bg-[#29472f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]"
              >
                <Plus aria-hidden="true" size={17} />
                Share a meal
              </button>
            </div>
            {publishedMessage && (
              <p
                role="status"
                className="mb-0 mt-3 rounded-xl bg-[#eff5eb] px-4 py-3 text-sm text-[#36583b]"
              >
                {publishedMessage}
              </p>
            )}
            <GlobalFeed
              posts={globalFeed.posts}
              loading={globalFeed.loading}
              error={globalFeed.error}
              hasMore={globalFeed.hasMore}
              loadingMore={globalFeed.loadingMore}
              loadMoreError={globalFeed.loadMoreError}
              currentUserId={currentUserId}
              onRetry={globalFeed.reload}
              onLoadMore={globalFeed.loadMore}
              onEditPost={setEditingPost}
              onDeletePost={openDelete}
            />
          </>
        )}
      </div>

      {isPublishOpen && (
        <PublishMealDialog onClose={closePublish} onPublished={handlePublished} />
      )}

      {editingPost && (
        <EditMealPostDialog
          post={editingPost}
          onClose={closeEdit}
          onUpdated={handleUpdated}
        />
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

      {isFriendsListOpen && (
        <FriendsPanel
          friends={friends}
          loading={friendsLoading}
          error={friendsError}
          requestCount={receivedRequests.length}
          removingFriendId={removingFriendId}
          onClose={() => (onCloseFriends ? onCloseFriends() : setIsFriendsListOpen(false))}
          onOpenRequests={openRequests}
          onOpenAddFriend={() => setIsAddFriendOpen(true)}
          onRemoveFriend={handleRemoveFriend}
        />
      )}

      {isAddFriendOpen && (
        <AddFriendDialog
          username={username}
          results={results}
          sentUserIds={sentUserIds}
          isSearching={isSearching}
          sendingUserId={sendingUserId}
          hasSearched={hasSearched}
          error={error}
          success={success}
          onUsernameChange={(event) => {
            setUsername(event.target.value)
            setError('')
            setSuccess('')
            setResults([])
            setHasSearched(false)
          }}
          onSearch={handleSearch}
          onSendRequest={handleSendRequest}
          onClose={resetAddFriend}
        />
      )}

      {isRequestsOpen && (
        <FriendRequestsDialog
          receivedRequests={receivedRequests}
          sentRequests={sentRequests}
          activeTab={activeRequestsTab}
          loading={requestsLoading}
          receivedError={requestsError}
          sentError={sentRequestsError}
          respondingRequestId={respondingRequestId}
          cancellingRequestId={cancellingRequestId}
          onSelectTab={setActiveRequestsTab}
          onRespond={respondToRequest}
          onCancelRequest={cancelSentRequest}
          onClose={closeRequests}
        />
      )}
    </section>
  )
}

export default SocialPage
