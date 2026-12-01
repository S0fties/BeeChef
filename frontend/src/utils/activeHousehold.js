// Remembers which household a user worked in last, so the app reopens it after
// a reload or a new login. The value lives in this browser only; it is a
// convenience, never a source of truth. The household list from the API decides
// whether the remembered id is still valid.

const KEY_PREFIX = 'beechef.activeHousehold'

const storageKey = (userId) => (userId == null ? KEY_PREFIX : `${KEY_PREFIX}.${userId}`)

export function readActiveHouseholdId(userId) {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    const id = Number(raw)
    return raw !== null && Number.isInteger(id) ? id : null
  } catch {
    return null
  }
}

export function saveActiveHouseholdId(userId, householdId) {
  try {
    if (householdId == null) {
      localStorage.removeItem(storageKey(userId))
    } else {
      localStorage.setItem(storageKey(userId), String(householdId))
    }
  } catch {
    // Storage can be blocked (private mode, strict settings); selection still
    // works for the current page, it just will not be remembered.
  }
}
