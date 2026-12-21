import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readActiveHouseholdId, saveActiveHouseholdId } from '../src/utils/activeHousehold.js'

describe('active household memory', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('remembers the household per user', () => {
    saveActiveHouseholdId(1, 10)
    saveActiveHouseholdId(2, 20)

    expect(readActiveHouseholdId(1)).toBe(10)
    expect(readActiveHouseholdId(2)).toBe(20)
  })

  it('returns null when nothing is remembered', () => {
    expect(readActiveHouseholdId(1)).toBeNull()
  })

  it('forgets the household when it is cleared', () => {
    saveActiveHouseholdId(1, 10)
    saveActiveHouseholdId(1, null)

    expect(readActiveHouseholdId(1)).toBeNull()
  })

  it('ignores a stored value that is not a household id', () => {
    localStorage.setItem('beechef.activeHousehold.1', 'abc')
    expect(readActiveHouseholdId(1)).toBeNull()

    localStorage.setItem('beechef.activeHousehold.1', '1.5')
    expect(readActiveHouseholdId(1)).toBeNull()
  })

  it('does not throw when browser storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(() => saveActiveHouseholdId(1, 10)).not.toThrow()
    expect(readActiveHouseholdId(1)).toBeNull()
  })
})
