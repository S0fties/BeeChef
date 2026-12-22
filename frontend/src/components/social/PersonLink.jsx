import ProfileLink from './ProfileLink.jsx'
import SocialAvatar from './SocialAvatar.jsx'
import { fullNameOf } from '../../utils/fullName'

// A person's photo, name and username, as shown on posts and in friend lists.
// Tapping it opens their profile.
function PersonLink({ person, avatarClassName }) {
  return (
    <ProfileLink person={person} className="flex min-w-0 flex-1 items-center gap-3">
      <SocialAvatar person={person} className={avatarClassName} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-[#2e4433]">
          {fullNameOf(person)}
        </span>
        <span className="mt-0.5 block truncate text-xs text-[#81867c]">@{person.user_name}</span>
      </span>
    </ProfileLink>
  )
}

export default PersonLink
