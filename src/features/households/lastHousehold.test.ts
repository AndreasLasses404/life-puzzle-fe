import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearLastHouseholdId, getLastHouseholdId, setLastHouseholdId } from './lastHousehold'

describe('lastHousehold', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('round-trips the id', () => {
    setLastHouseholdId('abc')
    expect(getLastHouseholdId()).toBe('abc')
  })

  it('clears the id only when it matches', () => {
    setLastHouseholdId('abc')
    clearLastHouseholdId('other')
    expect(getLastHouseholdId()).toBe('abc')
    clearLastHouseholdId('abc')
    expect(getLastHouseholdId()).toBeNull()
  })

  it('returns null and does not throw when storage fails', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(getLastHouseholdId()).toBeNull()
    expect(() => setLastHouseholdId('abc')).not.toThrow()
  })
})
