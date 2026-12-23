import { Link } from 'react-router-dom'
import { useCallback, useState } from 'react'
import { ArrowLeft, LoaderCircle, LogOut, Plus, Trash2, TriangleAlert } from 'lucide-react'
import CreateHouseForm from '../components/house/CreateHouseForm.jsx'
import DeleteHouseholdConfirm from '../components/house/DeleteHouseholdConfirm.jsx'
import GrowPanel from '../components/house/GrowPanel.jsx'
import HouseholdBar from '../components/house/HouseholdBar.jsx'
import HouseholdMembersCard from '../components/house/HouseholdMembersCard.jsx'
import LeaveHouseholdConfirm from '../components/house/LeaveHouseholdConfirm.jsx'
import PendingInvitations from '../components/house/PendingInvitations.jsx'
import RenameHouseholdForm from '../components/house/RenameHouseholdForm.jsx'
import { isAdmin } from '../components/house/householdRoles.js'
import { useHouseholds } from '../hooks/useHouseholds'

/**
 * My Houses (reached from Profile): the household selector with the rename box,
 * the members of the active house, pending invitations, and at the very bottom
 * delete (admin) or leave (members). Creating a house is the button next to the title.
 *
 * This page is outside HouseholdLayout, so it owns its own useHouseholds() state.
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
  const admin = isAdmin(activeHousehold)
  const [renaming, setRenaming] = useState(false)
  // The cards below the members wait for the first list, so they do not jump down.
  const [membersLoaded, setMembersLoaded] = useState(false)
  const handleMembersLoaded = useCallback(() => setMembersLoaded(true), [])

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
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="m-0 text-[clamp(32px,5vw,48px)] font-bold tracking-[-1.5px] text-[#253b2d]">
              My Houses
            </h1>
          </div>

          <GrowPanel
            label="Create a new house"
            disabled={loading}
            triggerClassName="h-10 px-4 text-sm font-semibold text-[#36583b]"
            trigger={
              <>
                <Plus aria-hidden="true" size={16} />
                <span>Create house</span>
              </>
            }
          >
            {(close) => (
              <div className="p-3">
                <CreateHouseForm
                  onCreated={(created) => {
                    addHousehold(created)
                    close()
                  }}
                />
              </div>
            )}
          </GrowPanel>
        </div>
        <div>
          <p className="m-0 mt-1 text-sm text-[#7a8075]">
            Share a kitchen with the people you live with.
          </p>
        </div>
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
              <div className={`flex gap-2.5 ${
                renaming ? 'flex-col items-start' : 'flex-row items-center'
              } sm:flex-row sm:items-center`}>
                <HouseholdBar
                  variant="inline"
                  households={households}
                  activeHousehold={activeHousehold}
                  onSelect={selectHousehold}
                  showManageLink={false}
                />

                {admin && (
                  <RenameHouseholdForm
                    key={activeHousehold.id}
                    household={activeHousehold}
                    onSaved={updateHousehold}
                    onEditingChange={setRenaming}
                  />
                )}
              </div>
              <HouseholdMembersCard
                key={activeHousehold.id}
                household={activeHousehold}
                onLoaded={handleMembersLoaded}
              />
            </div>
          ) : (
            <p className="m-0 rounded-2xl bg-[#edf2e8] px-4 py-3 text-sm font-medium text-[#36583b]">
              You are not part of a house yet.
            </p>
          )}

          <div hidden={Boolean(activeHousehold) && !membersLoaded} className="space-y-6">
            <PendingInvitations onJoined={addHousehold} />

            {activeHousehold && !admin && (
              <div className="flex flex-col items-center border-t border-[#eeefe8] pt-8">
                <GrowPanel
                  key={activeHousehold.id}
                  label="Leave this house"
                  anchorClassName="mx-auto"
                  triggerClassName="h-12 px-6 text-sm font-semibold text-[#a33d2c]"
                  trigger={
                    <>
                      <LogOut aria-hidden="true" size={17} />
                      <span>Leave this house</span>
                    </>
                  }
                >
                  {(close) => (
                    <LeaveHouseholdConfirm
                      household={activeHousehold}
                      onLeft={removeHousehold}
                      onClose={close}
                    />
                  )}
                </GrowPanel>
              </div>
            )}

            {activeHousehold && admin && (
              <div className="flex flex-col items-center border-t border-[#eeefe8] pt-8 text-center">
                <GrowPanel
                  key={activeHousehold.id}
                  label="Delete this house"
                  anchorClassName="mx-auto"
                  triggerClassName="group h-14 px-8 text-base font-bold text-white"
                  surfaceClassName="border border-[#7a2e21] bg-[#a33d2c] shadow-md group-hover:bg-[#8f3526]"
                  panelSurfaceClassName="border border-[#7a2e21] bg-[#a33d2c]"
                  triggerRadius={{
                    borderTopLeftRadius: 16,
                    borderTopRightRadius: 16,
                    borderBottomLeftRadius: 16,
                    borderBottomRightRadius: 16,
                  }}
                  trigger={
                    <>
                      <TriangleAlert aria-hidden="true" size={20} />
                      <span>Delete this house</span>
                      <Trash2 aria-hidden="true" size={20} />
                    </>
                  }
                >
                  {(close) => (
                    <DeleteHouseholdConfirm
                      household={activeHousehold}
                      onDeleted={removeHousehold}
                      onClose={close}
                    />
                  )}
                </GrowPanel>
                <p className="m-0 mt-3 max-w-sm text-xs text-[#a33d2c]">
                  This permanently deletes {activeHousehold.name}.
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}

export default HouseholdPage