import { describe, expect, it } from 'vitest'
import type {
  GroceryItemResponse,
  GroceryListDetailResponse,
  GroceryListResponse,
} from '@/shared/api/types'
import {
  applyListToDetail,
  groupByCategory,
  partitionItems,
  removeItem,
  removeList,
  upsertItem,
  upsertList,
} from './groceryCache'

const list = (id: string, createdAtUtc: string, name = id): GroceryListResponse => ({
  id,
  householdId: 'h1',
  name,
  createdAtUtc,
  updatedAtUtc: null,
  status: 'Active',
  itemCount: 0,
  checkedItemCount: 0,
})

const item = (
  id: string,
  createdAtUtc: string,
  overrides: Partial<GroceryItemResponse> = {},
): GroceryItemResponse => ({
  id,
  groceryListId: 'l1',
  name: id,
  quantity: null,
  isChecked: false,
  position: 0,
  createdAtUtc,
  updatedAtUtc: null,
  ...overrides,
})

const detail = (items: GroceryItemResponse[]): GroceryListDetailResponse => ({
  id: 'l1',
  householdId: 'h1',
  name: 'ICA',
  items,
  createdAtUtc: '2026-12-01T10:00:00Z',
  updatedAtUtc: null,
  status: 'Active',
  itemCount: 0,
  checkedItemCount: 0,
})

describe('list reducers', () => {
  it('upsertList inserts newest first and replaces by id', () => {
    const older = list('a', '2026-12-01T10:00:00Z')
    const newer = list('b', '2026-12-02T10:00:00Z')
    expect(upsertList([older], newer)).toEqual([newer, older])
    const renamed = { ...older, name: 'Systemet' }
    expect(upsertList([newer, older], renamed)).toEqual([newer, renamed])
  })

  it('returns undefined when cache is empty', () => {
    const l = list('a', '2026-12-01T10:00:00Z')
    expect(upsertList(undefined, l)).toBeUndefined()
    expect(removeList(undefined, 'a')).toBeUndefined()
    expect(applyListToDetail(undefined, { ...l, id: 'l1' })).toBeUndefined()
    expect(upsertItem(undefined, item('x', '2026-12-01T10:00:00Z'))).toBeUndefined()
    expect(removeItem(undefined, 'x')).toBeUndefined()
  })

  it('removeList of unknown id returns the same reference', () => {
    const lists = [list('a', '2026-12-01T10:00:00Z')]
    expect(removeList(lists, 'zzz')).toBe(lists)
    expect(removeList(lists, 'a')).toEqual([])
  })

  it('applyListToDetail renames the matching detail only', () => {
    const d = detail([])
    const renamed = {
      ...list('l1', d.createdAtUtc),
      name: 'Willys',
      updatedAtUtc: '2026-12-03T10:00:00Z',
    }
    expect(applyListToDetail(d, renamed)).toMatchObject({ name: 'Willys', items: [] })
    expect(applyListToDetail(d, list('other', d.createdAtUtc))).toBe(d)
  })

  it('applyListToDetail sets and clears the shopper', () => {
    const d = detail([])
    const withShopper = applyListToDetail(d, {
      ...list('l1', d.createdAtUtc),
      shopperMemberId: 'm1',
    })
    expect(withShopper?.shopperMemberId).toBe('m1')
    const cleared = applyListToDetail(withShopper, {
      ...list('l1', d.createdAtUtc),
      shopperMemberId: null,
    })
    expect(cleared?.shopperMemberId).toBeNull()
  })

  it('applyListToDetail copies the status and completion', () => {
    const d = detail([])
    const done = applyListToDetail(d, {
      ...list('l1', d.createdAtUtc),
      status: 'Done',
      completedAtUtc: '2026-12-05T12:00:00Z',
      completedByMemberId: 'm1',
    })
    expect(done).toMatchObject({
      status: 'Done',
      completedAtUtc: '2026-12-05T12:00:00Z',
      completedByMemberId: 'm1',
    })
  })
})

describe('item reducers', () => {
  it('upsertItem ignores items of another list', () => {
    const d = detail([])
    expect(upsertItem(d, item('x', '2026-12-01T10:00:00Z', { groceryListId: 'l2' }))).toBe(d)
  })

  it('upsertItem keeps the newer cached item and force overrides it', () => {
    const cached = item('x', '2026-12-01T10:00:00Z', {
      isChecked: true,
      updatedAtUtc: '2026-12-01T12:00:05Z',
    })
    const stale = { ...cached, isChecked: false, updatedAtUtc: '2026-12-01T12:00:01Z' }
    const d = detail([cached])
    expect(upsertItem(d, stale)).toBe(d)
    expect(upsertItem(d, stale, { force: true })?.items).toEqual([stale])
  })

  it('upsertItem is idempotent', () => {
    const x = item('x', '2026-12-01T10:00:00Z')
    const once = upsertItem(detail([]), x)
    expect(upsertItem(once, x)).toEqual(once)
  })

  it('upsertItem inserts by createdAtUtc ascending', () => {
    const a = item('a', '2026-12-01T10:00:00Z')
    const c = item('c', '2026-12-01T12:00:00Z')
    const b = item('b', '2026-12-01T11:00:00Z')
    expect(upsertItem(detail([a, c]), b)?.items.map((i) => i.id)).toEqual(['a', 'b', 'c'])
  })

  it('removeItem of unknown id returns the same reference', () => {
    const d = detail([item('a', '2026-12-01T10:00:00Z')])
    expect(removeItem(d, 'zzz')).toBe(d)
    expect(removeItem(d, 'a')?.items).toEqual([])
  })

  it('partitionItems splits by isChecked and keeps order', () => {
    const a = item('a', '1', { isChecked: true })
    const b = item('b', '2')
    const c = item('c', '3', { isChecked: true })
    const d = item('d', '4')
    expect(partitionItems([a, b, c, d])).toEqual({ toBuy: [b, d], checked: [a, c] })
  })

  describe('groupByCategory', () => {
    it('groups in store order, leaves out empty groups and keeps input order within a group', () => {
      const items = [
        item('milk', '1', { category: 'Dairy' }),
        item('apple', '2', { category: 'Produce' }),
        item('cheese', '3', { category: 'Dairy' }),
        item('pen', '4', { category: 'Other' }),
      ]
      const groups = groupByCategory(items)
      expect(groups.map((g) => [g.category, g.label, g.items.map((i) => i.id)])).toEqual([
        ['Produce', 'Frukt & grönt', ['apple']],
        ['Dairy', 'Mejeri', ['milk', 'cheese']],
        ['Other', 'Övrigt', ['pen']],
      ])
    })

    it('puts uncategorised and unknown-category items in a last group', () => {
      const items = [
        item('a', '1'),
        item('b', '2', { category: 'Pets' }),
        item('c', '3', { category: 'bakery' }),
        item('d', '4', { category: null }),
      ]
      const groups = groupByCategory(items)
      expect(groups.map((g) => [g.category, g.label, g.items.map((i) => i.id)])).toEqual([
        ['Bakery', 'Bröd', ['c']],
        [null, 'Utan kategori', ['a', 'b', 'd']],
      ])
    })

    it('returns no groups for no items', () => {
      expect(groupByCategory([])).toEqual([])
    })
  })
})

describe('groupByCategory order', () => {
  it('orders each group by position, then oldest first, whatever order it is given in', () => {
    const items = [
      item('d3', '2026-12-01T10:00:03Z', { category: 'Dairy', position: 2 }),
      item('p2', '2026-12-01T10:00:09Z', { category: 'Produce', position: 1 }),
      item('d1', '2026-12-01T10:00:01Z', { category: 'Dairy', position: 0 }),
      item('p1', '2026-12-01T10:00:08Z', { category: 'Produce', position: 0 }),
      item('d2', '2026-12-01T10:00:02Z', { category: 'Dairy', position: 1 }),
    ]
    const groups = groupByCategory(items)
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([
      ['p1', 'p2'],
      ['d1', 'd2', 'd3'],
    ])
  })

  it('breaks equal positions by createdAtUtc and tolerates gaps', () => {
    const items = [
      item('new', '2026-12-03T10:00:00Z', { category: 'Dairy', position: 4 }),
      item('mid', '2026-12-02T10:00:00Z', { category: 'Dairy', position: 4 }),
      item('old', '2026-12-01T10:00:00Z', { category: 'Dairy', position: 4 }),
      item('first', '2026-12-04T10:00:00Z', { category: 'Dairy', position: 1 }),
      item('x', '2026-12-04T10:00:00Z', { position: 3 }),
      item('y', '2026-12-01T10:00:00Z', { category: 'Sauces', position: 3 }),
    ]
    const [dairy, none] = groupByCategory(items)
    expect(dairy.items.map((i) => i.id)).toEqual(['first', 'old', 'mid', 'new'])
    expect(none.items.map((i) => i.id)).toEqual(['y', 'x'])
  })
})
