import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { UsersRound } from 'lucide-react'
import AddFriendDialog from '../components/social/AddFriendDialog.jsx'
import FriendsPanel from '../components/social/FriendsPanel.jsx'
import FriendRequestsDialog from '../components/social/FriendRequestsDialog.jsx'
import MealFeed from '../components/social/MealFeed.jsx'
import ProfileSheetProvider from '../components/social/ProfileSheetProvider.jsx'
import PublishMealDialog from '../components/social/PublishMealDialog.jsx'
import ShareMealPrompt from '../components/social/ShareMealPrompt.jsx'
import { useMealFeed } from '../hooks/useMealFeed'
import { usePostReactions } from '../hooks/usePostReactions'
import { useUnseenFriendPosts } from '../hooks/useUnseenFriendPosts'
import { api } from '../services/api'

const PUBLISHED_MESSAGE_MS = 4000

// Page loaders for useMealFeed. They look up `api` at call time, so tests
// can replace its methods, and they keep their identity between renders.
const loadGlobalPage = (...args) => api.listMealPosts(...args)
const loadFriendsPage = (...args) => api.listFriendsMealPosts(...args)

const feeds = [
  { id: 'global', label: 'Global' },
  { id: 'friends', label: 'Friends' },
]

function SocialPage({ initialFriendsOpen = false, onCloseFriends }) {
  const [activeFeed, setActiveFeed] = useState('global')
  // The Friends Feed is fetched the first time its tab is opened, then kept.
  const [friendsFeedOpened, setFriendsFeedOpened] = useState(false)
  const globalFeed = useMealFeed(loadGlobalPage)
  const friendsFeed = useMealFeed(loadFriendsPage, { enabled: friendsFeedOpened })
  const { reload: reloadFriendsFeed } = friendsFeed
  const [unseenFriendPosts, markFriendPostsSeen] = useUnseenFriendPosts()
  const { updateReactions: updateGlobalReactions, changeCommentCount: changeGlobalCount } =
    globalFeed
  const { updateReactions: updateFriendsReactions, changeCommentCount: changeFriendsCount } =
    friendsFeed
  // A post can be in both feeds, so a reaction or comment updates both copies.
  const applyReactions = useCallback(
    (postId, reactions) => {
      updateGlobalReactions(postId, reactions)
      updateFriendsReactions(postId, reactions)
    },
    [updateGlobalReactions, updateFriendsReactions],
  )
  const postReactions = usePostReactions(applyReactions)
  const handleCommentCountChange = useCallback(
    (postId, change) => {
      changeGlobalCount(postId, change)
      changeFriendsCount(postId, change)
    },
    [changeGlobalCount, changeFriendsCount],
  )
  const [isPublishOpen, setIsPublishOpen] = useState(false)
  const [published, setPublished] = useState(false)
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
  const pendingRequestCount = receivedRequests.length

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
      // A profile opened from one of these lists lies on top and closes first.
      const profileOpen = document.querySelector('[data-profile-sheet]')
      if (event.key === 'Escape' && !profileOpen) {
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
    if (!published) return undefined
    const timer = setTimeout(() => setPublished(false), PUBLISHED_MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [published])

  const openPublish = () => {
    setPublished(false)
    setIsPublishOpen(true)
  }

  const closePublish = useCallback(() => setIsPublishOpen(false), [])

  // Your own posts are not in the feeds, so the confirmation links to them.
  const handlePublished = useCallback(() => {
    setIsPublishOpen(false)
    setPublished(true)
  }, [])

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

  // Who counts as a friend changed, so the Friends Feed may show other posts.
  const refreshFriendsFeed = () => {
    if (friendsFeedOpened) reloadFriendsFeed()
  }

  const addToFriends = ({ id, user_name, name, surname, has_photo }) => {
    setFriends((previous) => {
      if (previous.some((friend) => friend.id === id)) return previous
      return [...previous, { id, user_name, name, surname, has_photo }].sort((first, second) =>
        first.user_name.localeCompare(second.user_name),
      )
    })
  }

  // A friend request was sent, taken back or answered in someone's profile;
  // the lists and the badge on this page follow.
  const handleFriendStatusChange = (person, status) => {
    setSentUserIds((previous) => {
      const next = new Set(previous)
      if (status === 'request_sent') next.add(person.id)
      else next.delete(person.id)
      return next
    })
    if (status === 'request_sent') return
    setReceivedRequests((previous) => previous.filter((item) => item.user_id !== person.id))
    setSentRequests((previous) => previous.filter((item) => item.user_id !== person.id))
    if (status === 'friends') {
      addToFriends(person)
      refreshFriendsFeed()
    }
  }

  const openFeed = (id) => {
    setActiveFeed(id)
    if (id !== 'friends') return
    setFriendsFeedOpened(true)
    if (unseenFriendPosts > 0) {
      // A feed that was loaded before does not have the new posts yet.
      refreshFriendsFeed()
      markFriendPostsSeen()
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
      refreshFriendsFeed()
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
        refreshFriendsFeed()
        addToFriends({ ...request, id: request.user_id })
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

  const feedProps = (feed) => ({
    posts: feed.posts,
    loading: feed.loading,
    error: feed.error,
    hasMore: feed.hasMore,
    loadingMore: feed.loadingMore,
    loadMoreError: feed.loadMoreError,
    onRetry: feed.reload,
    onLoadMore: feed.loadMore,
    onReact: postReactions.react,
    pendingReactionIds: postReactions.pendingIds,
    failedReactionPostId: postReactions.failedPostId,
    onCommentCountChange: handleCommentCountChange,
  })

  return (
    <ProfileSheetProvider onFriendStatusChange={handleFriendStatusChange}>
      <section className="mx-auto w-full max-w-[630px]">
        <div className="sticky top-0 z-20 -mx-6 -mt-12 flex h-14 items-stretch justify-between border-b border-[#e9e9df] bg-white/95 px-2 backdrop-blur-xl max-[520px]:-mx-4 max-[520px]:-mt-8">
          <div className="flex flex-1 items-stretch" role="tablist" aria-label="Social feed">
            {feeds.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeFeed === id}
                aria-label={
                  id === 'friends' && unseenFriendPosts > 0
                    ? `${label} (${unseenFriendPosts} new post${unseenFriendPosts === 1 ? '' : 's'})`
                    : undefined
                }
                onClick={() => openFeed(id)}
                className={`relative flex min-w-0 flex-1 items-center justify-center px-4 text-sm font-semibold transition-colors ${
                  activeFeed === id
                    ? 'text-[#253b2d]'
                    : 'text-[#92958b] hover:text-[#4e5e4d]'
                }`}
              >
                {label}
                {id === 'friends' && unseenFriendPosts > 0 && (
                  <span
                    aria-hidden="true"
                    className="ml-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#b94332] px-1 text-[10px] font-bold leading-none text-white"
                  >
                    {unseenFriendPosts > 99 ? '99+' : unseenFriendPosts}
                  </span>
                )}
                {activeFeed === id && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-8 bottom-0 h-[3px] rounded-full bg-[#36583b]"
                  />
                )}
              </button>
            ))}
          </div>
          {/* Pending requests are shown here too, so they are noticed before the friends list is opened. */}
          <button
            type="button"
            onClick={openFriendsList}
            className="relative my-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#36583b] transition hover:bg-[#f1f3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]"
            aria-label={`My friends${pendingRequestCount ? ` (${pendingRequestCount} friend request${pendingRequestCount === 1 ? '' : 's'})` : ''}`}
          >
            <UsersRound aria-hidden="true" size={21} strokeWidth={1.9} />
            {pendingRequestCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#b94332] px-1 text-[10px] font-bold leading-none text-white"
              >
                {pendingRequestCount > 99 ? '99+' : pendingRequestCount}
              </span>
            )}
          </button>
        </div>

        <div
          className="min-h-[calc(100dvh-190px)]"
          role="tabpanel"
          aria-label={`${activeFeed} feed`}
        >
          <ShareMealPrompt onShare={openPublish} />
          {published && (
            <p
              role="status"
              className="mb-0 mt-3 rounded-xl bg-[#eff5eb] px-4 py-3 text-sm text-[#36583b]"
            >
              Your meal was published.{' '}
              <Link to="/profile/posts" className="font-semibold underline-offset-2 hover:underline">
                See your posts
              </Link>
            </p>
          )}
          {activeFeed === 'global' ? (
            <MealFeed {...feedProps(globalFeed)} />
          ) : (
            <MealFeed
              {...feedProps(friendsFeed)}
              emptyTitle="No posts from your friends yet"
              emptyText="Meals shared by your friends will show up here."
              emptyAction={{ label: 'Find friends', onClick: () => setIsAddFriendOpen(true) }}
            />
          )}
        </div>

        {isPublishOpen && (
          <PublishMealDialog onClose={closePublish} onPublished={handlePublished} />
        )}

        {isFriendsListOpen && (
          <FriendsPanel
            friends={friends}
            loading={friendsLoading}
            error={friendsError}
            requestCount={pendingRequestCount}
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
    </ProfileSheetProvider>
  )
}

export default SocialPage
