import { useCallback, useState } from 'react'
import UserProfileSheet from './UserProfileSheet.jsx'
import { ProfileSheetContext } from '../../context/profileSheet'

/**
 * Lets every name inside it open that person's profile.
 *
 * onFriendStatusChange(person, status) is called after a friend request is
 * sent, taken back or answered in the profile, so the page can keep up.
 */
function ProfileSheetProvider({ onFriendStatusChange, children }) {
  const [person, setPerson] = useState(null)
  const close = useCallback(() => setPerson(null), [])

  return (
    <ProfileSheetContext value={setPerson}>
      {children}
      {person && (
        <UserProfileSheet
          key={person.id}
          person={person}
          onFriendStatusChange={onFriendStatusChange}
          onClose={close}
        />
      )}
    </ProfileSheetContext>
  )
}

export default ProfileSheetProvider
