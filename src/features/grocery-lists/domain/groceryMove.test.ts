import { describe, expect, it } from 'vitest'
import type { GroceryItemResponse, GroceryListDetailResponse } from '@/shared/api/types'
import { affectedItems, applyMove, categoryIdFor, dropIndex, serverGroup } from './groceryMove'

let created = 0
const item = (
  id: string,
  category: string | null,
  position: number,
  overrides: Partial<GroceryItemResponse> = {},
): GroceryItemResponse => ({
  id,
  groceryListId: 'l1',
  name: id,
  quantity: null,
  isChecked: false,
  category,
  position,
  createdAtUtc: `2026-12-01T10:00:${String(10 + created++).padStart(2, '0')}Z`,
  updatedAtUtc: null,
  ...overrides,
})

const detail = (items: GroceryItemResponse[]): GroceryListDetailResponse => ({
  id: 'l1',
  householdId: 'h1',
  name: 'ICA',
  items,
  createdAtUtc: '2026-12-01T09:00:00Z',
  updatedAtUtc: null,
  status: 'Active',
  categories: [],
})

const order = (d: GroceryListDetailResponse | undefined, category: string | null) =>
  serverGroup(d?.items ?? [], category).map((i) => `${i.id}:${i.position}`)

describe('categoryIdFor', () => {
  const categories = [
    { id: 'c-dairy', name: 'Dairy' },
    { id: 'c-produce', name: 'Produce' },
  ]

  it('finds the id of the category with that name, null for no category', () => {
    expect(categoryIdFor(categories, 'Produce')).toBe('c-produce')
    expect(categoryIdFor(categories, null)).toBeNull()
  })

  it('is undefined for a name the list has no category for', () => {
    expect(categoryIdFor(categories, 'Snacks')).toBeUndefined()
    expect(categoryIdFor([], 'Dairy')).toBeUndefined()
  })
})

describe('serverGroup', () => {
  it('groups by the raw category value and orders by position, then oldest first', () => {
    const a = item('a', 'Dairy', 3)
    const b = item('b', 'Dairy', 1)
    const c = item('c', 'Dairy', 1)
    const other = item('x', 'Produce', 0)
    const none = item('n', null, 0)
    const unknown = item('u', 'Sauces', 0)
    expect(serverGroup([a, other, c, none, b, unknown], 'Dairy').map((i) => i.id)).toEqual([
      'b',
      'c',
      'a',
    ])
    expect(serverGroup([a, none, unknown], null).map((i) => i.id)).toEqual(['n'])
    expect(serverGroup([a, none, unknown], 'Sauces').map((i) => i.id)).toEqual(['u'])
  })
})

describe('dropIndex', () => {
  it('counts the server group, not the neighbour position (positions have gaps)', () => {
    const items = [item('a', 'Dairy', 0), item('b', 'Dairy', 5), item('c', 'Dairy', 9)]
    expect(dropIndex(items, 'a', 'Dairy', 'c')).toBe(1)
    expect(dropIndex(items, 'c', 'Dairy', 'b')).toBe(1)
    expect(dropIndex(items, 'c', 'Dairy', 'a')).toBe(0)
  })

  it('counts ticked items between unticked ones', () => {
    const items = [
      item('a', 'Dairy', 0),
      item('t1', 'Dairy', 1, { isChecked: true }),
      item('t2', 'Dairy', 2, { isChecked: true }),
      item('b', 'Dairy', 3),
      item('c', 'Dairy', 4),
    ]
    // c lands in front of b: after a and both ticked items.
    expect(dropIndex(items, 'c', 'Dairy', 'b')).toBe(3)
    // a lands in front of c: b is the only unticked item in front, but t1 and t2 count too.
    expect(dropIndex(items, 'a', 'Dairy', 'c')).toBe(3)
  })

  it('drops at the end of a group: the size of the group without the moved item', () => {
    const items = [
      item('a', 'Dairy', 0),
      item('b', 'Dairy', 4),
      item('t', 'Dairy', 7, { isChecked: true }),
      item('p', 'Produce', 0),
    ]
    expect(dropIndex(items, 'a', 'Dairy', null)).toBe(2)
    expect(dropIndex(items, 'p', 'Dairy', null)).toBe(3)
  })

  it('uses the raw category group: null and unknown categories are separate groups', () => {
    const items = [
      item('n1', null, 0),
      item('n2', null, 1),
      item('u1', 'Sauces', 0),
      item('u2', 'Sauces', 1),
    ]
    expect(dropIndex(items, 'u2', 'Sauces', 'u1')).toBe(0)
    expect(dropIndex(items, 'u1', 'Sauces', null)).toBe(1)
    expect(dropIndex(items, 'u1', null, null)).toBe(2)
    expect(dropIndex(items, 'u1', null, 'n2')).toBe(1)
  })

  it('places before an item of another raw group by server order', () => {
    const items = [
      item('n1', null, 0),
      item('n2', null, 1),
      item('n3', null, 2),
      item('u1', 'Sauces', 1, { createdAtUtc: '2026-12-01T10:30:00Z' }),
    ]
    // u1 sorts after n2 (position 1, older n2 first) and before n3.
    expect(dropIndex(items, 'n3', null, 'u1')).toBe(2)
  })
})

describe('applyMove', () => {
  it('moves inside a group and renumbers it 0..n-1', () => {
    const d = detail([item('a', 'Dairy', 0), item('b', 'Dairy', 4), item('c', 'Dairy', 9)])
    expect(order(applyMove(d, 'c', 'Dairy', 0), 'Dairy')).toEqual(['c:0', 'a:1', 'b:2'])
    expect(order(applyMove(d, 'a', 'Dairy', 1), 'Dairy')).toEqual(['b:0', 'a:1', 'c:2'])
  })

  it('puts the item last when the index is past the end', () => {
    const d = detail([item('a', 'Dairy', 0), item('b', 'Dairy', 1), item('c', 'Dairy', 2)])
    expect(order(applyMove(d, 'a', 'Dairy', 99), 'Dairy')).toEqual(['b:0', 'c:1', 'a:2'])
  })

  it('changes category: the target is renumbered with the item in it, the source closes the gap', () => {
    const d = detail([
      item('a', 'Dairy', 0),
      item('b', 'Dairy', 1),
      item('c', 'Dairy', 2),
      item('p', 'Produce', 3),
      item('q', 'Produce', 8),
    ])
    const next = applyMove(d, 'b', 'Produce', 1)
    expect(order(next, 'Produce')).toEqual(['p:0', 'b:1', 'q:2'])
    expect(order(next, 'Dairy')).toEqual(['a:0', 'c:1'])
    expect(next?.items.find((i) => i.id === 'b')?.category).toBe('Produce')
  })

  it('moves into and out of the uncategorised group with null', () => {
    const d = detail([item('a', 'Dairy', 0), item('n', null, 0), item('u', 'Sauces', 0)])
    const toNone = applyMove(d, 'a', null, 0)
    expect(order(toNone, null)).toEqual(['a:0', 'n:1'])
    expect(toNone?.items.find((i) => i.id === 'a')?.category).toBeNull()
    expect(order(applyMove(d, 'n', 'Dairy', 5), 'Dairy')).toEqual(['a:0', 'n:1'])
    // The unknown category is a group of its own: moving inside it leaves the others alone.
    const same = applyMove(d, 'u', 'Sauces', 0)
    expect(same).toBe(d)
  })

  it('keeps ticked items in the numbering', () => {
    const d = detail([
      item('a', 'Dairy', 0),
      item('t', 'Dairy', 1, { isChecked: true }),
      item('b', 'Dairy', 2),
    ])
    expect(order(applyMove(d, 'b', 'Dairy', 1), 'Dairy')).toEqual(['a:0', 'b:1', 't:2'])
  })

  it('returns the same reference when nothing changes', () => {
    const d = detail([item('a', 'Dairy', 0), item('b', 'Dairy', 1)])
    expect(applyMove(d, 'a', 'Dairy', 0)).toBe(d)
    expect(applyMove(d, 'b', 'Dairy', 1)).toBe(d)
    expect(applyMove(d, 'b', 'Dairy', 50)).toBe(d)
    expect(applyMove(d, 'missing', 'Dairy', 0)).toBe(d)
    expect(applyMove(undefined, 'a', 'Dairy', 0)).toBeUndefined()
  })

  it('only replaces the items it changes and leaves the input alone', () => {
    const a = item('a', 'Dairy', 0)
    const b = item('b', 'Dairy', 1)
    const p = item('p', 'Produce', 0)
    const d = detail([a, b, p])
    const next = applyMove(d, 'b', 'Dairy', 0)
    expect(next?.items[2]).toBe(p)
    expect(b.position).toBe(1)
    expect(d.items[0]).toBe(a)
  })
})

describe('affectedItems', () => {
  it('returns every item of the source and the target group', () => {
    const items = [
      item('a', 'Dairy', 0),
      item('t', 'Dairy', 1, { isChecked: true }),
      item('p', 'Produce', 0),
      item('f', 'Frozen', 0),
    ]
    expect(affectedItems(items, 'Dairy', 'Produce').map((i) => i.id)).toEqual(['a', 't', 'p'])
    expect(affectedItems(items, 'Dairy', 'Dairy').map((i) => i.id)).toEqual(['a', 't'])
  })
})
