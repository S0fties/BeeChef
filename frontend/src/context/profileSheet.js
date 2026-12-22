import { createContext, useContext } from 'react'

export const ProfileSheetContext = createContext(null)

/**
 * Returns a function that opens a person's profile, or null where profiles
 * cannot be opened (names are plain text there).
 */
export const useOpenProfile = () => useContext(ProfileSheetContext)
