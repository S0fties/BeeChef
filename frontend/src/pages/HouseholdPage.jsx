import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, LoaderCircle } from 'lucide-react'
import CreateHouseForm from '../components/house/CreateHouseForm.jsx'
import HouseDetailsCard from '../components/house/HouseDetailsCard.jsx'
import HouseMembersList from '../components/house/HouseMembersList.jsx'
import HouseSwitcher from '../components/house/HouseSwitcher.jsx'
import InviteFriendsPanel from '../components/house/InviteFriendsPanel.jsx'
import PendingInvitations from '../components/house/PendingInvitations.jsx'
import { api } from '../services/api'

function HouseholdPage() {
  const [households, setHouseholds] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedId, setSelectedId] = useState(null)

  // Members are stored together with the house they belong to. While the
  // selected house differs from membersState.householdId, members are loading.
  const [membersState, setMembersState] = useState({
    householdId: null,
    members: [],
    error: '',
  })

  // Fall back to the first house when nothing (or a deleted house) is selected.
  const selectedHouse =
    households.find((household) => household.id === selectedId) ?? households[0] ?? null
  const selectedHouseId = selectedHouse?.id ?? null

  useEffect(() => {
    let ignore = false
    api
      .listHouseholds()
      .then((data) => {
        if (ignore) return
        setHouseholds(data)
        setLoadError('')
      })
      .catch((err) => {
        if (!ignore) setLoadError(err?.message || 'Could not load your houses.')
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [reloadKey])

  useEffect(() => {
    if (selectedHouseId === null) return undefined
    let ignore = false
    api
      .listHouseholdMembers(selectedHouseId)
      .then((members) => {
        if (!ignore) setMembersState({ householdId: selectedHouseId, members, error: '' })
      })
      .catch((err) => {
        if (ignore) return
        setMembersState({
          householdId: selectedHouseId,
          members: [],
          error: err?.message || 'Could not load the members.',
        })
      })
    return () => {
      ignore = true
    }
  }, [selectedHouseId])

  const membersLoading = selectedHouseId !== null && membersState.householdId !== selectedHouseId
  const memberIds = membersLoading
    ? null
    : new Set(membersState.members.map((member) => member.user_id))

  const handleRetry = () => {
    setLoading(true)
    setLoadError('')
    setReloadKey((key) => key + 1)
  }

  // Used for both a freshly created house and one joined through an invitation.
  const addAndSelect = (household) => {
    setHouseholds((current) =>
      current.some((item) => item.id === household.id) ? current : [...current, household],
    )
    setSelectedId(household.id)
  }

  const handleRenamed = (updated) => {
    setHouseholds((current) =>
      current.map((household) => (household.id === updated.id ? updated : household)),
    )
  }

  const handleDeleted = (householdId) => {
    setHouseholds((current) => current.filter((household) => household.id !== householdId))
    setSelectedId(null)
  }

  const handleMemberRemoved = (userId) => {
    setMembersState((current) => ({
      ...current,
      members: current.members.filter((member) => member.user_id !== userId),
    }))
  }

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
      ) : loadError ? (
        <div className="space-y-3">
          <p
            role="alert"
            className="m-0 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
          >
            {loadError}
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="rounded-lg bg-[#253b2d] px-4 py-2 text-sm text-white transition-opacity hover:opacity-90"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          {selectedHouse ? (
            <div className="space-y-4">
              <HouseSwitcher
                households={households}
                selectedId={selectedHouse.id}
                onSelect={setSelectedId}
              />
              <HouseDetailsCard
                key={selectedHouse.id}
                household={selectedHouse}
                onRenamed={handleRenamed}
                onDeleted={handleDeleted}
              />
              <div className="grid items-start gap-4 md:grid-cols-2">
                <HouseMembersList
                  key={`members-${selectedHouse.id}`}
                  household={selectedHouse}
                  members={membersState.members}
                  loading={membersLoading}
                  error={membersLoading ? '' : membersState.error}
                  onRemoved={handleMemberRemoved}
                />
                {selectedHouse.role === 'owner' && (
                  <InviteFriendsPanel
                    key={`invite-${selectedHouse.id}`}
                    household={selectedHouse}
                    memberIds={memberIds}
                  />
                )}
              </div>
            </div>
          ) : (
            <p className="m-0 rounded-2xl bg-[#edf2e8] px-4 py-3 text-sm font-medium text-[#36583b]">
              You are not part of a house yet.
            </p>
          )}

          <div className="grid items-start gap-4 md:grid-cols-2">
            <CreateHouseForm onCreated={addAndSelect} />
            <PendingInvitations onJoined={addAndSelect} />
          </div>
        </>
      )}
    </section>
  )
}

export default HouseholdPage
