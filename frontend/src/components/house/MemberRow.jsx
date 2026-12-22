import UserAvatar from '../UserAvatar.jsx'

const initialsOf = (person) =>
  `${person.name?.charAt(0) ?? ''}${person.surname?.charAt(0) ?? ''}`.toUpperCase() ||
  person.user_name.charAt(0).toUpperCase()

/**
 * One person in a household or friends list: photo (or initials), full name and
 * username on the left, and whatever the caller passes as children on the right
 * (role label, action buttons, status text).
 */
function MemberRow({ person, children }) {
  return (
    <li
      aria-label={`@${person.user_name}`}
      className="flex flex-wrap items-center gap-3 border-b border-[#eeefe8] py-3 last:border-b-0"
    >
      {person.has_photo ? (
        // Household members carry a user_id, friends an id.
        <UserAvatar
          userId={person.user_id ?? person.id}
          userName={person.name || person.user_name}
          hasPhoto
          className="h-9 w-9 rounded-lg"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f6ecc9] text-xs font-bold text-[#7a5d12]"
        >
          {initialsOf(person)}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-sm font-semibold text-[#253b2d]">
          {person.name} {person.surname}
        </p>
        <p className="m-0 truncate text-xs text-[#81867c]">@{person.user_name}</p>
      </div>
      {children}
    </li>
  )
}

export default MemberRow
