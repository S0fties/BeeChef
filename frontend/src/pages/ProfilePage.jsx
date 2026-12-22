import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Camera,
  ChevronRight,
  Heart,
  Home,
  Leaf,
  LoaderCircle,
  Settings as SettingsIcon,
} from 'lucide-react'
import { add_photo, get_my_photo } from '../api/user_pp.js'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import { MAX_AVATAR_SIDE, prepareForUpload } from '../utils/imageProcessing'

const SETTINGS_LINKS = [
  { label: 'Your Houses', to: '/household', icon: Home },
  { label: 'Your Diet', to: '/diets', icon: Leaf },
  { label: 'Food Preferences', to: '/preferences', icon: Heart },
  { label: 'Account Settings', to: '/settings', icon: SettingsIcon },
]

function Profile({
  user,
  photoUrl,
  uploadingPhoto,
  photoError,
  onPhotoUpload,
  counts,
  countsLoading,
}) {
  const fileInputRef = useRef(null)
  const fullName = [user?.name, user?.surname].filter(Boolean).join(' ')
  const initial = (user?.name || user?.user_name || 'U').charAt(0).toUpperCase()

  const stats = [
    { label: 'Friends', count: counts.friends, to: '/friends' },
    { label: 'Shares', count: counts.shares, to: '/profile/posts' },
    { label: 'Houses', count: counts.houses, to: '/household' },
  ]

  const handleFileChange = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onPhotoUpload(file)
  }

  return (
    <div className="rounded-2xl border border-[#e9e9df] bg-white p-4 shadow-xs sm:p-6">
      <div className="flex items-center gap-4 sm:gap-6">
        {/* Left side: profile picture */}
        <div className="relative shrink-0">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-[#e9e9df] bg-[#edf2e8] text-2xl font-bold text-[#36583b] sm:h-24 sm:w-24 sm:text-3xl">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={fullName ? `${fullName}'s profile` : 'Profile picture'}
                className="h-full w-full object-cover"
              />
            ) : (
              <span aria-hidden="true">{initial}</span>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload profile picture"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingPhoto}
            aria-label="Change profile picture"
            className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#36583b] text-white shadow-sm transition hover:bg-[#29472f] disabled:opacity-60"
          >
            {uploadingPhoto ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Right side: identity + clickable counts */}
        <div className="min-w-0 flex-1">
          <div className="mb-2">
            <p className="m-0 truncate text-base font-bold text-[#253b2d] sm:text-lg">
              {fullName || user?.user_name || 'BeeChef User'}
            </p>
            {user?.user_name && (
              <p className="m-0 truncate text-xs text-[#7a8075] sm:text-sm">
                @{user.user_name}
              </p>
            )}
          </div>

          <nav aria-label="Profile statistics" className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {stats.map((stat) => (
              <Link
                key={stat.label}
                to={stat.to}
                className="flex min-h-[48px] flex-col items-center justify-center rounded-xl bg-[#fbfaf6] px-1.5 py-2 text-center transition hover:bg-[#edf2e8] active:bg-[#e1ead8]"
              >
                <span className="text-base font-bold leading-tight text-[#253b2d] sm:text-lg">
                  {countsLoading ? '—' : stat.count}
                </span>
                <span className="mt-0.5 text-[11px] font-medium text-[#536453] sm:text-xs">
                  {stat.label}
                </span>
              </Link>
            ))}
          </nav>
        </div>
      </div>

      {photoError && (
        <p role="alert" className="m-0 mt-3 text-xs text-[#a33d2c]">
          {photoError}
        </p>
      )}
    </div>
  )
}

function Settings({ invitationCount }) {
  return (
    <nav
      aria-label="Profile settings"
      className="overflow-hidden rounded-2xl border border-[#e9e9df] bg-white shadow-xs divide-y divide-[#eeece4]"
    >
      {SETTINGS_LINKS.map((item) => {
        const Icon = item.icon
        const badge = item.to === '/household' ? invitationCount : 0
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-label={
              badge
                ? `${item.label} (${badge} ${badge === 1 ? 'invitation' : 'invitations'})`
                : undefined
            }
            className="flex min-h-[58px] items-center justify-between gap-3 px-4 py-3.5 text-[#253b2d] transition hover:bg-[#f7f8f4] active:bg-[#edf2e8] sm:px-5"
          >
            <span className="flex items-center gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#edf2e8] text-[#36583b]">
                <Icon className="h-4.5 w-4.5" aria-hidden="true" strokeWidth={1.9} />
              </span>
              <span className="text-sm font-semibold sm:text-base">{item.label}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {badge > 0 && (
                <span
                  aria-hidden="true"
                  className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#b94332] px-1.5 text-[11px] font-bold leading-none text-white"
                >
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
              <ChevronRight className="h-5 w-5 shrink-0 text-[#81867c]" aria-hidden="true" />
            </span>
          </Link>
        )
      })}
    </nav>
  )
}

function ProfilePage() {
  const { user } = useAuth()
  const [photoUrl, setPhotoUrl] = useState(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [counts, setCounts] = useState({ friends: 0, shares: 0, houses: 0 })
  const [countsLoading, setCountsLoading] = useState(true)
  const [invitationCount, setInvitationCount] = useState(0)

  useEffect(() => {
    let active = true
    let objectUrl = null

    get_my_photo()
      .then((blob) => {
        if (!active || !blob || blob.size === 0) return
        objectUrl = URL.createObjectURL(blob)
        setPhotoUrl(objectUrl)
      })
      .catch(() => {
        // User may not have uploaded a profile picture yet.
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [])

  useEffect(() => {
    let active = true

    Promise.allSettled([
      typeof api.listFriends === 'function' ? api.listFriends() : Promise.resolve([]),
      // Counted on the server, so every post is included, not just one feed page.
      typeof api.countMyMealPosts === 'function'
        ? api.countMyMealPosts()
        : Promise.resolve({ count: 0 }),
      typeof api.listHouseholds === 'function' ? api.listHouseholds() : Promise.resolve([]),
    ]).then(([friendsRes, postsRes, housesRes]) => {
      if (!active) return

      const friendsCount =
        friendsRes.status === 'fulfilled' && Array.isArray(friendsRes.value)
          ? friendsRes.value.length
          : 0

      const housesCount =
        housesRes.status === 'fulfilled' && Array.isArray(housesRes.value)
          ? housesRes.value.length
          : 0

      const sharesCount =
        postsRes.status === 'fulfilled' ? postsRes.value?.count ?? 0 : 0

      setCounts({
        friends: friendsCount,
        shares: sharesCount,
        houses: housesCount,
      })
      setCountsLoading(false)
    })

    return () => {
      active = false
    }
  }, [user?.id, user?.user_name])

  useEffect(() => {
    let active = true
    api
      .listInvitations()
      .then((invitations) => {
        if (active) setInvitationCount(invitations.length)
      })
      .catch(() => {}) // only a hint; My Houses shows the error itself
    return () => {
      active = false
    }
  }, [user?.id])

  const handlePhotoUpload = async (file) => {
    setPhotoError('')
    setUploadingPhoto(true)
    try {
      await add_photo(await prepareForUpload(file, MAX_AVATAR_SIDE))
      const blob = await get_my_photo()
      if (blob && blob.size > 0) {
        setPhotoUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev)
          return URL.createObjectURL(blob)
        })
      }
    } catch (err) {
      setPhotoError(err?.message || 'Could not update profile picture.')
    } finally {
      setUploadingPhoto(false)
    }
  }

  return (
    <section className="mx-auto w-full max-w-xl space-y-5">
      <h1 className="m-0 text-[clamp(28px,5vw,40px)] font-bold tracking-[-1.2px] text-[#253b2d]">
        Profile
      </h1>

      <Profile
        user={user}
        photoUrl={photoUrl}
        uploadingPhoto={uploadingPhoto}
        photoError={photoError}
        onPhotoUpload={handlePhotoUpload}
        counts={counts}
        countsLoading={countsLoading}
      />

      <Settings invitationCount={invitationCount} />
    </section>
  )
}

export default ProfilePage
