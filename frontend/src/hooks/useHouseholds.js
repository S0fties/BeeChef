import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'
import { readActiveHouseholdId, saveActiveHouseholdId } from '../utils/activeHousehold'

const LOAD_ERROR = 'Could not load your houses.'

/**
 * Loads the current user's households and tracks the active one.
 *
 * The active household is remembered per user, so every page that uses this
 * hook (Inventory, My Houses) opens the same house, including after the user
 * logs out and back in. If the remembered house is gone, the first one is used.
 */
export function useHouseholds() {
  const userId = useAuth()?.user?.id ?? null

  const [households, setHouseholds] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(() => readActiveHouseholdId(userId))

  const activeHousehold =
    households.find((household) => household.id === selectedId) ?? households[0] ?? null

  const applyList = useCallback((data) => {
    setHouseholds(Array.isArray(data) ? data : [])
    setError('')
  }, [])

  useEffect(() => {
    let ignore = false
    api
      .listHouseholds()
      .then((data) => {
        if (!ignore) applyList(data)
      })
      .catch((err) => {
        if (!ignore) setError(err?.message || LOAD_ERROR)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [applyList])

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      applyList(await api.listHouseholds())
    } catch (err) {
      setError(err?.message || LOAD_ERROR)
    } finally {
      setLoading(false)
    }
  }, [applyList])

  const selectHousehold = useCallback(
    (householdId) => {
      setSelectedId(householdId)
      saveActiveHouseholdId(userId, householdId)
    },
    [userId],
  )

  const addHousehold = useCallback(
    (household) => {
      setHouseholds((current) =>
        current.some((item) => item.id === household.id) ? current : [...current, household],
      )
      selectHousehold(household.id)
    },
    [selectHousehold],
  )

  const updateHousehold = useCallback((updated) => {
    setHouseholds((current) =>
      current.map((household) => (household.id === updated.id ? updated : household)),
    )
  }, [])

  const removeHousehold = useCallback(
    (householdId) => {
      const remaining = households.filter((household) => household.id !== householdId)
      const nextActive =
        activeHousehold && activeHousehold.id !== householdId
          ? activeHousehold
          : remaining[0] ?? null
      setHouseholds(remaining)
      selectHousehold(nextActive?.id ?? null)
    },
    [households, activeHousehold, selectHousehold],
  )

  return {
    households,
    activeHousehold,
    loading,
    error,
    reload,
    selectHousehold,
    addHousehold,
    updateHousehold,
    removeHousehold,
  }
}
