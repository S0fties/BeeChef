import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, LoaderCircle } from 'lucide-react'
import CreateHouseForm from '../components/house/CreateHouseForm.jsx'
import HouseholdBar from '../components/house/HouseholdBar.jsx'
import HouseholdMembersCard from '../components/house/HouseholdMembersCard.jsx'
import PendingInvitations from '../components/house/PendingInvitations.jsx'
import { useHouseholds } from '../hooks/useHouseholds'

/**
 * My Houses (reached from Profile): the same household bar as Inventory, the
 * members of the active house, and the create / join flows. The active house
 * is shared with Inventory through useHouseholds.
 */
function HouseholdPage() {
  const {
    households,
    activeHousehold,
    loading,
    error,
    reload,
    selectHousehold,
    addHousehold,
    updateHousehold,
    removeHousehold,
  } = useHouseholds()
  const [membersRefreshKey, setMembersRefreshKey] = useState(0)

  return (
    <section className="w-full space-y-6">
      <div>
        <Link
          to="/profile"
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#36583b] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to profile
        </Link>
        <h1 className="m-0 text-[clamp(32px,5vw,48px)] font-bold tracking-[-1.5px] text-[#253b2d]">
          My Houses
        </h1>
        <p className="m-0 mt-1 text-sm text-[#7a8075]">
          Share a kitchen with the people you live with.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-12 text-[#52704d]">
          <LoaderCircle aria-label="Loading houses" size={26} className="animate-spin" />
        </div>
      ) : error ? (
        <div className="space-y-3">
          <p
            role="alert"
            className="m-0 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
          >
            {error}
          </p>
          <button
            type="button"
            onClick={reload}
            className="rounded-lg bg-[#253b2d] px-4 py-2 text-sm text-white transition-opacity hover:opacity-90"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          {activeHousehold ? (
            <div className="space-y-4">
              <HouseholdBar
                households={households}
                activeHousehold={activeHousehold}
                onSelect={selectHousehold}
                onUpdated={updateHousehold}
                onDeleted={removeHousehold}
                onMembersChanged={() => setMembersRefreshKey((key) => key + 1)}
                showManageLink={false}
              />
              <HouseholdMembersCard
                household={activeHousehold}
                refreshKey={membersRefreshKey}
              />
            </div>
          ) : (
            <p className="m-0 rounded-2xl bg-[#edf2e8] px-4 py-3 text-sm font-medium text-[#36583b]">
              You are not part of a house yet.
            </p>
          )}

          <div className="grid items-start gap-4 md:grid-cols-2">
            <CreateHouseForm onCreated={addHousehold} />
            <PendingInvitations onJoined={addHousehold} />
          </div>
        </>
      )}
    </section>
  )
}

export default HouseholdPage
