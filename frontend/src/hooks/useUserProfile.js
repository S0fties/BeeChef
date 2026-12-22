import { useCallback, useEffect, useState } from 'react'
import { api } from '../services/api'

const LOAD_ERROR = 'Could not load this profile.'
const ACTION_ERROR = 'Could not update the friend request. Please try again.'

/**
 * A person's public profile and the friend request actions on it.
 *
 * onFriendStatusChange(person, status) is called after each successful action.
 */
export function useUserProfile(person, onFriendStatusChange) {
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')
  // Bumped by "Try again" to load the profile once more.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    api
      .getUserProfile(person.id)
      .then((loaded) => {
        if (active) setProfile(loaded)
      })
      .catch((requestError) => {
        if (active) setLoadError(requestError?.message || LOAD_ERROR)
      })
    return () => {
      active = false
    }
  }, [person.id, attempt])

  const retry = useCallback(() => {
    setLoadError('')
    setAttempt((current) => current + 1)
  }, [])

  // Runs one request, then shows the status it leads to.
  const change = async (send, status) => {
    setSaving(true)
    setActionError('')
    try {
      const result = await send()
      setProfile((current) => ({
        ...current,
        friend_status: status,
        friend_request_id: status === 'request_sent' ? result.id : null,
      }))
      onFriendStatusChange?.(person, status)
    } catch (requestError) {
      setActionError(requestError?.message || ACTION_ERROR)
      // The other person may have acted meanwhile, so show how things stand now.
      setAttempt((current) => current + 1)
    } finally {
      setSaving(false)
    }
  }

  const requestId = profile?.friend_request_id
  return {
    profile,
    loadError,
    retry,
    saving,
    actionError,
    addFriend: () => change(() => api.sendFriendRequest(person.id), 'request_sent'),
    cancelRequest: () => change(() => api.cancelFriendRequest(requestId), 'none'),
    acceptRequest: () => change(() => api.acceptFriendRequest(requestId), 'friends'),
    declineRequest: () => change(() => api.declineFriendRequest(requestId), 'none'),
  }
}
