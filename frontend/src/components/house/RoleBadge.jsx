const ROLE_LABELS = {
  owner: 'Owner',
  member: 'Member',
}

function RoleBadge({ role }) {
  const isOwner = role === 'owner'
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        isOwner ? 'bg-[#253b2d] text-white' : 'bg-[#edf2e8] text-[#456346]'
      }`}
    >
      {ROLE_LABELS[role] ?? role}
    </span>
  )
}

export default RoleBadge
