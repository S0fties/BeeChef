import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from '../src/context/AuthContext'
import { useHouseholds } from '../src/hooks/useHouseholds'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listHouseholds: vi.fn(),
  },
}))

vi.mock('../src/context/AuthContext', () => ({
  useAuth: vi.fn(),
}))

const flat = { id: 1, name: 'Student Flat', role: 'owner' }
const family = { id: 2, name: 'Family Home', role: 'member' }
const weekend = { id: 3, name: 'Weekend Apartment', role: 'member' }

const storageKey = (userId) => `beechef.activeHousehold.${userId}`

async function renderLoadedHook() {
  const hook = renderHook(() => useHouseholds())
  await waitFor(() => expect(hook.result.current.loading).toBe(false))
  return hook
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  useAuth.mockReturnValue({ user: { id: 7 } })
  api.listHouseholds.mockResolvedValue([flat, family, weekend])
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useHouseholds loading', () => {
  it('starts in a loading state and then exposes the households', async () => {
    const { result } = renderHook(() => useHouseholds())

    expect(result.current.loading).toBe(true)
    expect(result.current.activeHousehold).toBeNull()

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.households).toEqual([flat, family, weekend])
    expect(result.current.error).toBe('')
  })

  it('falls back to the first household when nothing was used before', async () => {
    const { result } = await renderLoadedHook()

    expect(result.current.activeHousehold).toEqual(flat)
  })

  it('reopens the household the user used last', async () => {
    localStorage.setItem(storageKey(7), '2')

    const { result } = await renderLoadedHook()

    expect(result.current.activeHousehold).toEqual(family)
  })

  it('ignores a remembered household the user no longer belongs to', async () => {
    localStorage.setItem(storageKey(7), '99')

    const { result } = await renderLoadedHook()

    expect(result.current.activeHousehold).toEqual(flat)
  })

  it('keeps the remembered household separate for each user', async () => {
    localStorage.setItem(storageKey(8), '3')

    const { result } = await renderLoadedHook()

    expect(result.current.activeHousehold).toEqual(flat)
  })

  it('has no active household when the user has none', async () => {
    api.listHouseholds.mockResolvedValue([])

    const { result } = await renderLoadedHook()

    expect(result.current.households).toEqual([])
    expect(result.current.activeHousehold).toBeNull()
  })

  it('reports a loading error', async () => {
    api.listHouseholds.mockRejectedValue(new Error(''))

    const { result } = await renderLoadedHook()

    expect(result.current.error).toBe('Could not load your houses.')
    expect(result.current.households).toEqual([])
  })

  it('reloads the list on demand and clears a previous error', async () => {
    api.listHouseholds
      .mockRejectedValueOnce(new Error('Server down'))
      .mockResolvedValueOnce([family])
    const { result } = await renderLoadedHook()
    expect(result.current.error).toBe('Server down')

    await act(() => result.current.reload())

    expect(result.current.error).toBe('')
    expect(result.current.households).toEqual([family])
    expect(result.current.activeHousehold).toEqual(family)
  })
})

describe('useHouseholds selection', () => {
  it('switches the active household and remembers it', async () => {
    const { result } = await renderLoadedHook()

    act(() => result.current.selectHousehold(3))

    expect(result.current.activeHousehold).toEqual(weekend)
    expect(localStorage.getItem(storageKey(7))).toBe('3')
  })

  it('remembers the choice across a fresh mount, like a new login', async () => {
    const first = await renderLoadedHook()
    act(() => first.result.current.selectHousehold(2))
    first.unmount()

    const { result } = await renderLoadedHook()

    expect(result.current.activeHousehold).toEqual(family)
  })

  it('adds a new household and makes it active', async () => {
    const { result } = await renderLoadedHook()
    const created = { id: 4, name: 'New Place', role: 'owner' }

    act(() => result.current.addHousehold(created))

    expect(result.current.households).toEqual([flat, family, weekend, created])
    expect(result.current.activeHousehold).toEqual(created)
    expect(localStorage.getItem(storageKey(7))).toBe('4')
  })

  it('does not duplicate a household that is already listed', async () => {
    const { result } = await renderLoadedHook()

    act(() => result.current.addHousehold(family))

    expect(result.current.households).toHaveLength(3)
    expect(result.current.activeHousehold).toEqual(family)
  })

  it('updates a household in place, for example after a rename', async () => {
    const { result } = await renderLoadedHook()
    const renamed = { ...flat, name: 'Cozy Flat' }

    act(() => result.current.updateHousehold(renamed))

    expect(result.current.households[0]).toEqual(renamed)
    expect(result.current.activeHousehold).toEqual(renamed)
  })

  it('moves to another household when the active one is removed', async () => {
    localStorage.setItem(storageKey(7), '1')
    const { result } = await renderLoadedHook()

    act(() => result.current.removeHousehold(1))

    expect(result.current.households).toEqual([family, weekend])
    expect(result.current.activeHousehold).toEqual(family)
    expect(localStorage.getItem(storageKey(7))).toBe('2')
  })

  it('keeps the active household when another one is removed', async () => {
    localStorage.setItem(storageKey(7), '3')
    const { result } = await renderLoadedHook()

    act(() => result.current.removeHousehold(1))

    expect(result.current.activeHousehold).toEqual(weekend)
  })

  it('forgets the choice once the last household is removed', async () => {
    api.listHouseholds.mockResolvedValue([flat])
    const { result } = await renderLoadedHook()

    act(() => result.current.removeHousehold(1))

    expect(result.current.activeHousehold).toBeNull()
    expect(localStorage.getItem(storageKey(7))).toBeNull()
  })
})

describe('useHouseholds storage edge cases', () => {
  it('still works when browser storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    const { result } = await renderLoadedHook()
    act(() => result.current.selectHousehold(2))

    expect(result.current.activeHousehold).toEqual(family)
  })

  it('works without a signed-in user context', async () => {
    useAuth.mockReturnValue(null)
    localStorage.setItem('beechef.activeHousehold', '3')

    const { result } = await renderLoadedHook()

    expect(result.current.activeHousehold).toEqual(weekend)
  })
})
