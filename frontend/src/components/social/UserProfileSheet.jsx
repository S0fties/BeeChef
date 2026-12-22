import { useCallback } from 'react'
import { X } from 'lucide-react'
import FriendActions from './FriendActions.jsx'
import MealFeed from './MealFeed.jsx'
import SocialAvatar from './SocialAvatar.jsx'
import { ProfileSheetContext } from '../../context/profileSheet'
import { useMealFeed } from '../../hooks/useMealFeed'
import { useSheet } from '../../hooks/useSheet'
import { useUserProfile } from '../../hooks/useUserProfile'
import { api } from '../../services/api'
import { fullNameOf } from '../../utils/fullName'

const sharedLabel = (count) => `${count} ${count === 1 ? 'meal' : 'meals'} shared`

/**
 * Someone's public profile: who they are, how you are connected, and the
 * meals they shared. `person` is what the tapped name already knew, so the
 * header is there at once while the rest loads.
 */
function UserProfileSheet({ person, onFriendStatusChange, onClose }) {
  const { sheetRef, closeRef } = useSheet(onClose)
  const {
    profile,
    loadError,
    retry,
    saving,
    actionError,
    addFriend,
    cancelRequest,
    acceptRequest,
    declineRequest,
  } = useUserProfile(person, onFriendStatusChange)
  const loadPage = useCallback((options) => api.listUserPosts(person.id, options), [person.id])
  const feed = useMealFeed(loadPage)

  return (
    <div
      data-profile-sheet
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#17251c]/40 backdrop-blur-[2px] sm:items-center sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-profile-name"
        className="flex h-[min(88dvh,800px)] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[28px] bg-[#fbfaf6] pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-[28px] sm:pb-0"
      >
        <header className="flex items-start gap-4 bg-white px-5 pt-5">
          <SocialAvatar person={profile ?? person} className="h-16 w-16 text-xl" />
          <div className="min-w-0 flex-1 pt-1">
            <h2 id="user-profile-name" className="m-0 truncate text-xl font-bold text-[#253b2d]">
              {fullNameOf(profile ?? person)}
            </h2>
            <p className="m-0 mt-0.5 truncate text-sm text-[#81867c]">
              @{(profile ?? person).user_name}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#697065] transition hover:bg-[#f2f4ee] hover:text-[#253b2d] focus-visible:outline-2 focus-visible:outline-[#36583b]"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </header>

        {/* The height is reserved, so the posts do not jump when this loads. */}
        <div className="min-h-[92px] border-b border-[#eeece4] bg-white px-5 pb-4 pt-3">
          {profile && (
            <>
              <p className="m-0 mb-3 text-xs font-medium text-[#81867c]">
                {sharedLabel(profile.post_count)}
              </p>
              <FriendActions
                status={profile.friend_status}
                saving={saving}
                onAdd={addFriend}
                onCancel={cancelRequest}
                onAccept={acceptRequest}
                onDecline={declineRequest}
              />
            </>
          )}
          {!profile && loadError && (
            <div className="flex items-center justify-between gap-3">
              <p role="alert" className="m-0 text-sm text-[#a33d2c]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={retry}
                className="h-10 shrink-0 rounded-xl border border-[#d8dfd2] bg-white px-4 text-sm font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8]"
              >
                Try again
              </button>
            </div>
          )}
          {actionError && (
            <p
              role="alert"
              className="m-0 mt-3 rounded-xl bg-[#fff1ed] px-3 py-2 text-sm text-[#a33d2c]"
            >
              {actionError}
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5">
          {/* Every post here is theirs, so their name does not open the profile again. */}
          <ProfileSheetContext value={null}>
            <MealFeed
              posts={feed.posts}
              loading={feed.loading}
              error={feed.error}
              hasMore={feed.hasMore}
              loadingMore={feed.loadingMore}
              loadMoreError={feed.loadMoreError}
              emptyText="Meals they share will show up here."
              onRetry={feed.reload}
              onLoadMore={feed.loadMore}
            />
          </ProfileSheetContext>
        </div>
      </section>
    </div>
  )
}

export default UserProfileSheet
