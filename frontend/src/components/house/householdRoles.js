// The backend stores the household creator as "owner"; the product and the
// requirements call that role "Admin", so the UI always shows the Admin label.
const ROLE_LABELS = {
  owner: 'Admin',
  member: 'Member',
}

export const roleLabel = (role) => ROLE_LABELS[role] ?? role

export const isAdmin = (household) => household?.role === 'owner'
