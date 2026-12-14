import { createContext, useContext } from 'react'

export const HouseholdContext = createContext(null)

/**
 * Read the household state provided by HouseholdLayout.
 * Returns whatever useHouseholds() returns (households, activeHousehold, ...).
 */
export function useActiveHousehold() {
  const value = useContext(HouseholdContext)
  if (!value) {
    throw new Error('useActiveHousehold must be used inside <HouseholdLayout>')
  }
  return value
}
