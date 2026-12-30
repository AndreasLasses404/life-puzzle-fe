import { describe, expect, it } from 'vitest'
import type {
  GroceryItemResponse,
  GroceryListDetailResponse,
  GroceryListResponse,
} from '@/shared/api/types'
import {
  applyCategoryOrder,
  applyListToDetail,
  groupByCategory,
  itemsInCategory,
  partitionItems,
  removeCategory,
  removeItem,
  removeList,
  renameCategory,
  replaceCategories,
  upsertCategory,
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
  categories: [],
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
    const categories = (...names: string[]) => names.map((name, position) => ({ name, position }))

    it('shows every category in stored order, empty ones included, keeping input order', () => {
      const items = [
        item('milk', '1', { category: 'Mejeri' }),
        item('apple', '2', { category: 'Frukt' }),
        item('cheese', '3', { category: 'Mejeri' }),
      ]
      const groups = groupByCategory(items, [
        { name: 'Mejeri', position: 1 },
        { name: 'Frukt', position: 0 },
        { name: 'Fryst', position: 2 },
      ])
      expect(groups.map((g) => [g.category, g.label, g.items.map((i) => i.id)])).toEqual([
        ['Frukt', 'Frukt', ['apple']],
        ['Mejeri', 'Mejeri', ['milk', 'cheese']],
        ['Fryst', 'Fryst', []],
      ])
    })

    it('matches categories ignoring case and puts the rest in a last group', () => {
      const items = [
        item('a', '1'),
        item('b', '2', { category: 'Djur' }),
        item('c', '3', { category: 'bröd' }),
        item('d', '4', { category: null }),
      ]
      const groups = groupByCategory(items, categories('Bröd'))
      expect(groups.map((g) => [g.category, g.label, g.items.map((i) => i.id)])).toEqual([
        ['Bröd', 'Bröd', ['c']],
        [null, 'Utan kategori', ['a', 'b', 'd']],
      ])
    })

    it('keeps a category named "none" apart from the uncategorised group', () => {
      const groups = groupByCategory(
        [item('a', '1', { category: 'none' }), item('b', '2')],
        categories('none'),
      )
      expect(groups.map((g) => [g.category, g.items.map((i) => i.id)])).toEqual([
        ['none', ['a']],
        [null, ['b']],
      ])
    })

    it('returns no groups for no categories and no items', () => {
      expect(groupByCategory([], [])).toEqual([])
    })
  })

  it('itemsInCategory finds ticked and unticked items ignoring case', () => {
    const items = [
      item('a', '1', { category: 'Mejeri' }),
      item('b', '2', { category: 'mejeri', isChecked: true }),
      item('c', '3', { category: 'Frukt' }),
      item('d', '4'),
    ]
    expect(itemsInCategory(items, 'MEJERI').map((i) => i.id)).toEqual(['a', 'b'])
  })

  describe('categories', () => {
    const category = (id: string, name: string, position: number, groceryListId = 'l1') => ({
      id,
      groceryListId,
      name,
      position,
    })
    const withCategories = (categories: ReturnType<typeof category>[]) =>
      ({ ...detail([]), categories }) satisfies GroceryListDetailResponse

    it('upsertCategory adds in stored order and ignores other lists or repeats', () => {
      const d = withCategories([category('c1', 'Frukt', 0), category('c3', 'Fryst', 2)])
      const added = upsertCategory(d, category('c2', 'Mejeri', 1))
      expect(added?.categories.map((c) => c.name)).toEqual(['Frukt', 'Mejeri', 'Fryst'])
      expect(upsertCategory(added, category('c2', 'Mejeri', 1))).toBe(added)
      expect(upsertCategory(d, category('c9', 'X', 0, 'other'))).toBe(d)
      expect(upsertCategory(undefined, category('c2', 'Mejeri', 1))).toBeUndefined()
    })

    it('removeCategory removes by id and leaves the cache alone otherwise', () => {
      const d = withCategories([category('c1', 'Frukt', 0), category('c2', 'Mejeri', 1)])
      expect(removeCategory(d, 'l1', 'c1')?.categories.map((c) => c.id)).toEqual(['c2'])
      expect(removeCategory(d, 'l1', 'nope')).toBe(d)
      expect(removeCategory(d, 'other', 'c1')).toBe(d)
    })

    describe('renameCategory', () => {
      const base = () =>
        ({
          ...detail([
            item('a', '1', { category: 'Mejeri' }),
            item('b', '2', { category: 'mejeri', isChecked: true }),
            item('c', '3', { category: 'Frukt' }),
            item('d', '4'),
          ]),
          categories: [category('c1', 'Frukt', 0), category('c2', 'Mejeri', 1)],
        }) satisfies GroceryListDetailResponse

      it('renames the category in place and its items, ticked ones and other casing included', () => {
        const d = base()
        const next = renameCategory(d, category('c2', 'Ost', 1))
        expect(next?.categories.map((c) => `${c.id}:${c.name}:${c.position}`)).toEqual([
          'c1:Frukt:0',
          'c2:Ost:1',
        ])
        expect(next?.items.map((i) => i.category)).toEqual(['Ost', 'Ost', 'Frukt', undefined])
        // Items of other categories are the very same objects, timestamps are untouched.
        expect(next?.items[2]).toBe(d.items[2])
        expect(next?.items[3]).toBe(d.items[3])
        expect(next?.items[0].updatedAtUtc).toBeNull()
      })

      it('handles a rename that only changes letter case', () => {
        const next = renameCategory(base(), category('c2', 'MEJERI', 1))
        expect(next?.categories[1].name).toBe('MEJERI')
        expect(next?.items.map((i) => i.category)).toEqual(['MEJERI', 'MEJERI', 'Frukt', undefined])
      })

      it('returns the same reference when there is nothing to change', () => {
        const d = base()
        expect(renameCategory(undefined, category('c2', 'Ost', 1))).toBeUndefined()
        expect(renameCategory(d, category('c2', 'Ost', 1, 'other'))).toBe(d)
        expect(renameCategory(d, category('nope', 'Ost', 1))).toBe(d)
        expect(renameCategory(d, category('c2', 'Mejeri', 1))).toBe(d)
      })
    })

    it('replaceCategories takes the new order, same reference when unchanged', () => {
      const d = withCategories([category('c1', 'Frukt', 0), category('c2', 'Mejeri', 1)])
      const reordered = replaceCategories(d, 'l1', [
        category('c2', 'Mejeri', 0),
        category('c1', 'Frukt', 1),
      ])
      expect(reordered?.categories.map((c) => c.name)).toEqual(['Mejeri', 'Frukt'])
      expect(replaceCategories(d, 'l1', d.categories)).toBe(d)
      expect(replaceCategories(d, 'other', [])).toBe(d)
    })

    it('applyCategoryOrder renumbers the categories in the order of the ids', () => {
      const d = withCategories([
        category('c1', 'Frukt', 0),
        category('c2', 'Mejeri', 1),
        category('c3', 'Fryst', 2),
      ])
      const next = applyCategoryOrder(d, 'l1', ['c3', 'c1', 'c2'])
      expect(next?.categories.map((c) => `${c.id}:${c.position}`)).toEqual(['c3:0', 'c1:1', 'c2:2'])
      expect(applyCategoryOrder(d, 'l1', ['c1', 'c2', 'c3'])).toBe(d)
      expect(applyCategoryOrder(d, 'other', ['c3', 'c1', 'c2'])).toBe(d)
      expect(applyCategoryOrder(undefined, 'l1', ['c1'])).toBeUndefined()
      // Unknown ids are skipped, categories left out keep their order at the end.
      expect(applyCategoryOrder(d, 'l1', ['c3', 'x'])?.categories.map((c) => c.id)).toEqual([
        'c3',
        'c1',
        'c2',
      ])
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
    const groups = groupByCategory(items, [
      { name: 'Produce', position: 0 },
      { name: 'Dairy', position: 1 },
    ])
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
    const [dairy, none] = groupByCategory(items, [{ name: 'Dairy', position: 0 }])
    expect(dairy.items.map((i) => i.id)).toEqual(['first', 'old', 'mid', 'new'])
    expect(none.items.map((i) => i.id)).toEqual(['y', 'x'])
  })
})
