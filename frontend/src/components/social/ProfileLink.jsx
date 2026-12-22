import { useOpenProfile } from '../../context/profileSheet'
import { fullNameOf } from '../../utils/fullName'

// Opens a person's profile when tapped. Where profiles cannot be opened it is
// just a wrapper around its children.
function ProfileLink({ person, className = '', children, ...rest }) {
  const openProfile = useOpenProfile()
  if (!openProfile) return <div className={className}>{children}</div>

  return (
    <button
      type="button"
      onClick={() => openProfile(person)}
      aria-label={`View ${fullNameOf(person)}'s profile`}
      className={`${className} rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]`}
      {...rest}
    >
      {children}
    </button>
  )
}

export default ProfileLink
