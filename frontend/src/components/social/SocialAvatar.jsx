import UserAvatar from '../UserAvatar.jsx'

// The round avatar used across the social pages, for any { id, user_name,
// name, has_photo } the API returns.
function SocialAvatar({ person, className = 'h-11 w-11' }) {
  return (
    <UserAvatar
      userId={person.id}
      userName={person.name || person.user_name}
      hasPhoto={person.has_photo}
      className={`${className} rounded-full`}
      initialClassName="bg-[#edf2e8] text-[#456346]"
    />
  )
}

export default SocialAvatar
