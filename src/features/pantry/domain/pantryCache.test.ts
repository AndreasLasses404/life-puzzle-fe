import { describe, expect, it } from 'vitest'
import type { PantryItemResponse } from '@/shared/api/types'
import { pantryMilk, pantryPasta, pantryPeas, pantrySalt, pantryYogurt } from '@/test/msw/fixtures'
import {
  adjustQuantity,
  filterByStorage,
  formatQuantity,
  isExpired,
  removePantryItem,
  selectAttentionRows,
  upsertPantryItem,
} from './pantryCache'

const names = (items: PantryItemResponse[] | undefined) => items?.map((i) => i.name)

describe('upsertPantryItem', () => {
  it('never creates a cache entry', () => {
    expect(upsertPantryItem(undefined, pantryMilk)).toBeUndefined()
  })

  it('inserts a new item by name', () => {
    expect(names(upsertPantryItem([pantryMilk, pantryPeas], pantryPasta))).toEqual([
      'Mjölk',
      'Pasta',
      'Ärtor',
    ])
    expect(names(upsertPantryItem([pantryMilk], pantryPeas))).toEqual(['Mjölk', 'Ärtor'])
  })

  it('replaces an existing item in place', () => {
    const updated = { ...pantryMilk, quantity: 5, updatedAtUtc: '2026-12-05T08:00:00Z' }
    const result = upsertPantryItem([pantryPasta, pantryMilk], updated)
    expect(names(result)).toEqual(['Pasta', 'Mjölk'])
    expect(result?.[1].quantity).toBe(5)
  })

  it('ignores an older item unless forced', () => {
    const cached = { ...pantryMilk, quantity: 5, updatedAtUtc: '2026-12-05T09:00:00Z' }
    const older = { ...pantryMilk, quantity: 1, updatedAtUtc: '2026-12-05T08:00:00Z' }
    const items = [cached]
    expect(upsertPantryItem(items, older)).toBe(items)
    expect(upsertPantryItem(items, older, { force: true })?.[0].quantity).toBe(1)
  })
})

describe('removePantryItem', () => {
  it('removes by id and keeps the reference when nothing matches', () => {
    expect(names(removePantryItem([pantryMilk, pantryPeas], pantryMilk.id))).toEqual(['Ärtor'])
    const items = [pantryMilk]
    expect(removePantryItem(items, 'other')).toBe(items)
    expect(removePantryItem(undefined, 'x')).toBeUndefined()
  })
})

describe('adjustQuantity', () => {
  it('adds the delta but never goes below 0', () => {
    expect(adjustQuantity([pantryMilk], pantryMilk.id, 1)?.[0].quantity).toBe(3)
    expect(adjustQuantity([pantryMilk], pantryMilk.id, -5)?.[0].quantity).toBe(0)
    const items = [pantryMilk]
    expect(adjustQuantity(items, 'other', 1)).toBe(items)
  })
})

describe('filterByStorage', () => {
  const all = [pantryMilk, pantryPeas, pantryPasta, pantrySalt]
  it('filters by storage place; items without one are only in "all"', () => {
    expect(names(filterByStorage(all, 'all'))).toEqual(['Mjölk', 'Ärtor', 'Pasta', 'Salt'])
    expect(names(filterByStorage(all, 'Fridge'))).toEqual(['Mjölk'])
    expect(names(filterByStorage(all, 'Freezer'))).toEqual(['Ärtor'])
    expect(names(filterByStorage(all, 'Cupboard'))).toEqual(['Pasta'])
  })
})

describe('selectAttentionRows', () => {
  const soon = { ...pantryMilk, id: 'soon', name: 'Snart', daysUntilExpiry: 3 }
  const lowAndSoon = {
    ...pantryPeas,
    id: 'both',
    name: 'Båda',
    isExpiringSoon: true,
    daysUntilExpiry: 0,
  }

  it('lists expiring items first, soonest and expired first, then low stock', () => {
    const rows = selectAttentionRows([pantryPeas, soon, pantryYogurt, pantryMilk], 10)
    expect(names(rows)).toEqual(['Yoghurt', 'Mjölk', 'Snart', 'Ärtor'])
  })

  it('counts an item that is both only once, as expiring', () => {
    expect(names(selectAttentionRows([pantryPeas, lowAndSoon], 10))).toEqual(['Båda', 'Ärtor'])
  })

  it('keeps at most the limit', () => {
    expect(selectAttentionRows([pantryPeas, soon, pantryYogurt, pantryMilk], 3)).toHaveLength(3)
  })
})

describe('isExpired / formatQuantity', () => {
  it('is expired only when the days until expiry are negative', () => {
    expect(isExpired(pantryYogurt)).toBe(true)
    expect(isExpired({ daysUntilExpiry: 0 })).toBe(false)
    expect(isExpired({ daysUntilExpiry: null })).toBe(false)
  })

  it('formats decimals with a comma', () => {
    expect(formatQuantity(2)).toBe('2')
    expect(formatQuantity(1.5)).toBe('1,5')
    expect(formatQuantity(1500)).toBe('1500')
  })
})
