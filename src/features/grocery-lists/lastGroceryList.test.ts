import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearLastGroceryListId,
  getLastGroceryListId,
  pickDefaultList,
  setLastGroceryListId,
} from './lastGroceryList'

describe('pickDefaultList', () => {
  const lists = [{ id: 'a' }, { id: 'b' }]

  it('picks the last used list', () => {
    expect(pickDefaultList(lists, 'b')).toEqual({ id: 'b' })
  })

  it('falls back to the newest when the last used one is gone', () => {
    expect(pickDefaultList(lists, 'gone')).toEqual({ id: 'a' })
    expect(pickDefaultList(lists, null)).toEqual({ id: 'a' })
  })

  it('is undefined without lists', () => {
    expect(pickDefaultList([], 'a')).toBeUndefined()
  })
})

describe('lastGroceryList', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('remembers the last list per household', () => {
    setLastGroceryListId('h1', 'l1')
    setLastGroceryListId('h2', 'l9')
    expect(getLastGroceryListId('h1')).toBe('l1')
    expect(getLastGroceryListId('h2')).toBe('l9')
  })

  it('clears only when the stored list is the given one', () => {
    setLastGroceryListId('h1', 'l1')
    clearLastGroceryListId('h1', 'other')
    expect(getLastGroceryListId('h1')).toBe('l1')
    clearLastGroceryListId('h1', 'l1')
    expect(getLastGroceryListId('h1')).toBeNull()
  })

  it('returns null when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(getLastGroceryListId('h1')).toBeNull()
  })
})
