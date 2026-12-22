/** "Maya Chen", or the username when there is no name. */
export const fullNameOf = (person) =>
  [person.name, person.surname].filter(Boolean).join(' ') || person.user_name
