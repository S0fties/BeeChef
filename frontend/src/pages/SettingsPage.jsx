import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, KeyRound, LogOut, UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../utils/accountRules.js'

function SettingsPage() {
  const { user, logout, changePassword, changeUsername } = useAuth()

  const [isUsernameOpen, setIsUsernameOpen] = useState(false)
  const [newUsername, setNewUsername] = useState(user?.user_name || '')
  const [usernameLoading, setUsernameLoading] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [usernameSuccess, setUsernameSuccess] = useState(false)

  const [isPasswordOpen, setIsPasswordOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState(false)

  const fullName = [user?.name, user?.surname].filter(Boolean).join(' ') || '—'

  const handleUsernameSubmit = async (e) => {
    e.preventDefault()
    const trimmed = newUsername.trim()
    setUsernameError('')
    setUsernameSuccess(false)

    if (!trimmed) {
      setUsernameError('Please enter a username.')
      return
    }
    if (trimmed.length < USERNAME_MIN_LENGTH || trimmed.length > USERNAME_MAX_LENGTH) {
      setUsernameError(
        `Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters long.`,
      )
      return
    }
    if (trimmed === user?.user_name) {
      setUsernameError('New username must be different from your current username.')
      return
    }

    setUsernameLoading(true)
    try {
      await changeUsername(trimmed)
      setUsernameSuccess(true)
      setTimeout(() => {
        setIsUsernameOpen(false)
        setUsernameSuccess(false)
      }, 1500)
    } catch (err) {
      setUsernameError(err?.message || 'Failed to update username. Please try again.')
    } finally {
      setUsernameLoading(false)
    }
  }

  const handleUsernameCancel = () => {
    setIsUsernameOpen(false)
    setUsernameError('')
    setUsernameSuccess(false)
    setNewUsername(user?.user_name || '')
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    setPasswordError('')
    setPasswordSuccess(false)
    if (newPassword.length < PASSWORD_MIN_LENGTH) {
      setPasswordError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`)
      return
    }
    setPasswordLoading(true)

    try {
      await changePassword({
        email: user?.email,
        current_password: currentPassword,
        new_password: newPassword,
      })

      setPasswordSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setTimeout(() => {
        setIsPasswordOpen(false)
        setPasswordSuccess(false)
      }, 1500)
    } catch (err) {
      setPasswordError(err?.message || 'Failed to update password. Please try again.')
    } finally {
      setPasswordLoading(false)
    }
  }

  const handlePasswordCancel = () => {
    setIsPasswordOpen(false)
    setPasswordError('')
    setPasswordSuccess(false)
    setCurrentPassword('')
    setNewPassword('')
  }

  return (
    <section className="mx-auto w-full max-w-xl space-y-4">
      <div>
        <Link
          to="/profile"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#36583b] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to profile
        </Link>
        <h1 className="m-0 text-[clamp(28px,5vw,40px)] font-bold tracking-[-1.2px] text-[#253b2d]">
          Account Settings
        </h1>
      </div>

      {/* Account Information */}
      <div className="rounded-2xl border border-[#e9e9df] bg-white p-4 shadow-xs sm:p-6">
        <h2 className="m-0 mb-4 text-base font-semibold text-[#253b2d]">
          Account Information
        </h2>
        <dl className="m-0 grid gap-3.5 text-[#253b2d]">
          <div>
            <dt className="text-xs font-medium text-[#7a8075]">Full name</dt>
            <dd className="m-0 mt-0.5 text-base font-medium">{fullName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#7a8075]">Username</dt>
            <dd className="m-0 mt-0.5 text-base font-medium">
              {user?.user_name ? `@${user.user_name}` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#7a8075]">Email</dt>
            <dd className="m-0 mt-0.5 break-all text-base font-medium">
              {user?.email || '—'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Extendible Change Username */}
      <div
        className={`w-full overflow-hidden rounded-2xl transition-all duration-300 ease-in-out ${
          isUsernameOpen
            ? 'max-h-[380px] border border-[#e9e9df] bg-white p-4 shadow-xs sm:p-6'
            : 'max-h-[48px] border border-transparent bg-[#36583b] p-0'
        }`}
      >
        {!isUsernameOpen ? (
          <button
            type="button"
            onClick={() => {
              setNewUsername(user?.user_name || '')
              setIsUsernameOpen(true)
            }}
            className="flex h-[48px] w-full items-center justify-center gap-2 px-4 text-sm font-semibold text-white transition hover:bg-[#29472f]"
          >
            <UserRound className="h-4 w-4" aria-hidden="true" />
            Change Username
          </button>
        ) : (
          <form onSubmit={handleUsernameSubmit} className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#edf2e8] text-[#36583b]">
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-base font-semibold text-[#253b2d]">
                  Change Username
                </span>
              </div>
              <button
                type="button"
                onClick={handleUsernameCancel}
                className="text-xs font-medium text-[#7a8075] hover:text-[#253b2d]"
              >
                Cancel
              </button>
            </div>

            {usernameError && (
              <p role="alert" className="m-0 rounded-xl bg-[#fff1ed] px-3.5 py-2.5 text-sm text-[#a33d2c]">
                {usernameError}
              </p>
            )}
            {usernameSuccess && (
              <p role="status" className="m-0 rounded-xl bg-[#eff5eb] px-3.5 py-2.5 text-sm text-[#36583b]">
                Username updated successfully!
              </p>
            )}

            <div>
              <label
                htmlFor="settings-username"
                className="block text-sm font-medium text-[#253b2d]"
              >
                New Username
              </label>
              <input
                id="settings-username"
                type="text"
                required
                maxLength={USERNAME_MAX_LENGTH}
                value={newUsername}
                onChange={(e) => {
                  setNewUsername(e.target.value)
                  setUsernameError('')
                  setUsernameSuccess(false)
                }}
                placeholder="Enter new username"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#d6d8ce] px-3.5 py-2 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={usernameLoading}
              className="min-h-[44px] w-full rounded-xl bg-[#36583b] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#29472f] disabled:opacity-50"
            >
              {usernameLoading ? 'Updating...' : 'Update Username'}
            </button>
          </form>
        )}
      </div>

      {/* Extendible Change Password */}
      <div
        className={`w-full overflow-hidden rounded-2xl transition-all duration-300 ease-in-out ${
          isPasswordOpen
            ? 'max-h-[460px] border border-[#e9e9df] bg-white p-4 shadow-xs sm:p-6'
            : 'max-h-[48px] border border-transparent bg-[#36583b] p-0'
        }`}
      >
        {!isPasswordOpen ? (
          <button
            type="button"
            onClick={() => setIsPasswordOpen(true)}
            className="flex h-[48px] w-full items-center justify-center gap-2 px-4 text-sm font-semibold text-white transition hover:bg-[#29472f]"
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            Change Password
          </button>
        ) : (
          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#edf2e8] text-[#36583b]">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-base font-semibold text-[#253b2d]">
                  Change Password
                </span>
              </div>
              <button
                type="button"
                onClick={handlePasswordCancel}
                className="text-xs font-medium text-[#7a8075] hover:text-[#253b2d]"
              >
                Cancel
              </button>
            </div>

            {passwordError && (
              <p role="alert" className="m-0 rounded-xl bg-[#fff1ed] px-3.5 py-2.5 text-sm text-[#a33d2c]">
                {passwordError}
              </p>
            )}
            {passwordSuccess && (
              <p role="status" className="m-0 rounded-xl bg-[#eff5eb] px-3.5 py-2.5 text-sm text-[#36583b]">
                Password updated successfully!
              </p>
            )}

            <div>
              <label
                htmlFor="settings-current-password"
                className="block text-sm font-medium text-[#253b2d]"
              >
                Current Password
              </label>
              <input
                id="settings-current-password"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#d6d8ce] px-3.5 py-2 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-new-password"
                className="block text-sm font-medium text-[#253b2d]"
              >
                New Password
              </label>
              <input
                id="settings-new-password"
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#d6d8ce] px-3.5 py-2 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={passwordLoading}
              className="min-h-[44px] w-full rounded-xl bg-[#36583b] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#29472f] disabled:opacity-50"
            >
              {passwordLoading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>

      {/* Log Out */}
      <button
        type="button"
        onClick={logout}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#d92d20] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#b42318] active:bg-[#9d0f07]"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Log out
      </button>
    </section>
  )
}

export default SettingsPage
