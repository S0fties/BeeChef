import { useMemo, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import HouseholdBar from '../house/HouseholdBar.jsx'
import { HouseholdContext } from '../../context/HouseHoldContext.js'
import { useHouseholds } from '../../hooks/useHouseholds.js'

/**
 * Layout route: renders the household switcher once at the top, centered,
 * and every child route renders below it through <Outlet />.
 *
 * useHouseholds() is called only here, so all child pages share the same
 * active household through context instead of each calling the hook.
 */
function HouseholdLayout() {
  const state = useHouseholds()
  // ASSUMPTION: adjust these names to what your hook actually returns.
  const {
    households,
    activeHousehold,
    selectHousehold,
    loading: householdsLoading,
    error: householdsError,
  } = state

  // Child pages can lock the switcher while they are busy (e.g. generating a recipe).
  const [switchLocked, setSwitchLocked] = useState(false)

  const value = useMemo(() => ({ ...state, setSwitchLocked }), [state])

  let bar
  if (householdsLoading) {
    bar = (
      <div className="flex py-2 text-[#52704d]">
        <LoaderCircle aria-label="Loading houses" size={20} className="animate-spin" />
      </div>
    )
  } else if (householdsError) {
    bar = (
      <p role="alert" className="m-0 text-xs font-medium text-[#b42318]">
        {householdsError}
      </p>
    )
  } else if (!activeHousehold) {
    bar = (
      <p className="m-0 text-xs text-[#697065]">
        You are not in a house yet.{' '}
        <Link to="/household" className="font-semibold text-[#36583b] underline">
          Create or join a house
        </Link>
      </p>
    )
  } else {
    bar = (
      <HouseholdBar
        households={households}
        activeHousehold={activeHousehold}
        onSelect={selectHousehold}
        disabled={switchLocked}
      />
    )
  }

  return (
    <HouseholdContext.Provider value={value}>
      {/* Fixed to the top edge, centered, and out of the page flow so it takes no space. */}
      <div className="pointer-events-none fixed left-1/2 top-0 z-30 max-w-[calc(100vw-16px)] -translate-x-1/2 pt-[env(safe-area-inset-top)]">
        <div className="pointer-events-auto">{bar}</div>
      </div>
      <Outlet />
    </HouseholdContext.Provider>
  )
}

export default HouseholdLayout
