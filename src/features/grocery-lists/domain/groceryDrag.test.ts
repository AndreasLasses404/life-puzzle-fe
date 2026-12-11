import { describe, expect, it } from 'vitest'
import type { GroceryItemResponse } from '@/shared/api/types'
import { groupByCategory } from './groceryCache'
import {
  describeTarget,
  originalTarget,
  planDrop,
  resolveTarget,
  stepTarget,
  type ShownGroup,
} from './groceryDrag'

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

const shown = (items: GroceryItemResponse[]): ShownGroup[] =>
  groupByCategory(items.filter((i) => !i.isChecked))

describe('planDrop', () => {
  const items = [
    item('p1', 'Produce', 0),
    item('d1', 'Dairy', 0),
    item('dt', 'Dairy', 1, { isChecked: true }),
    item('d2', 'Dairy', 2),
    item('d3', 'Dairy', 6),
    item('n1', null, 0),
    item('u1', 'Sauces', 0),
    item('u2', 'Sauces', 1),
  ]
  const groups = shown(items)

  it('keeps the category for a move inside the group and counts ticked items', () => {
    expect(planDrop(items, groups, 'd3', { group: 'Dairy', slot: 1 })).toEqual({
      itemId: 'd3',
      category: 'Dairy',
      position: 2,
    })
    expect(planDrop(items, groups, 'd1', { group: 'Dairy', slot: 2 })).toEqual({
      itemId: 'd1',
      category: 'Dairy',
      position: 3,
    })
  })

  it('sends the target category for another group, null for Utan kategori', () => {
    expect(planDrop(items, groups, 'p1', { group: 'Dairy', slot: 0 })).toEqual({
      itemId: 'p1',
      category: 'Dairy',
      position: 0,
    })
    expect(planDrop(items, groups, 'p1', { group: 'Dairy', slot: 3 })).toEqual({
      itemId: 'p1',
      category: 'Dairy',
      position: 4,
    })
    expect(planDrop(items, groups, 'd1', { group: 'none', slot: 0 })).toEqual({
      itemId: 'd1',
      category: null,
      position: 0,
    })
  })

  it('keeps an unknown category inside the shown Utan kategori group', () => {
    expect(planDrop(items, groups, 'u1', { group: 'none', slot: 2 })).toEqual({
      itemId: 'u1',
      category: 'Sauces',
      position: 1,
    })
  })

  it('sends null when an unknown-category item moves to Utan kategori from another group', () => {
    expect(planDrop(items, groups, 'd1', { group: 'none', slot: 3 })).toMatchObject({
      category: null,
      position: 1,
    })
  })

  it('sends nothing for the item back in its own slot', () => {
    expect(planDrop(items, groups, 'd2', { group: 'Dairy', slot: 1 })).toBeNull()
    expect(planDrop(items, groups, 'd1', { group: 'Dairy', slot: 0 })).toBeNull()
    expect(planDrop(items, groups, 'd3', { group: 'Dairy', slot: 2 })).toBeNull()
    expect(planDrop(items, groups, 'p1', { group: 'Produce', slot: 0 })).toBeNull()
  })

  it('returns null for an unknown item or a group that is not shown', () => {
    expect(planDrop(items, groups, 'nope', { group: 'Dairy', slot: 0 })).toBeNull()
    expect(planDrop(items, groups, 'd1', { group: 'Frozen', slot: 0 })).toBeNull()
  })
})

describe('stepTarget', () => {
  const items = [
    item('p1', 'Produce', 0),
    item('d1', 'Dairy', 0),
    item('d2', 'Dairy', 1),
    item('n1', null, 0),
  ]
  const groups = shown(items)

  it('moves one slot inside the group', () => {
    expect(stepTarget(groups, 'd1', { group: 'Dairy', slot: 0 }, 1)).toEqual({
      group: 'Dairy',
      slot: 1,
    })
    expect(stepTarget(groups, 'd2', { group: 'Dairy', slot: 1 }, -1)).toEqual({
      group: 'Dairy',
      slot: 0,
    })
  })

  it('crosses into the neighbouring shown group at the edge', () => {
    // d1 first in Dairy, up: end of Produce (which has one item).
    expect(stepTarget(groups, 'd1', { group: 'Dairy', slot: 0 }, -1)).toEqual({
      group: 'Produce',
      slot: 1,
    })
    // d2 is last of Dairy (slot 1 of 1 other): down enters the start of Utan kategori.
    expect(stepTarget(groups, 'd2', { group: 'Dairy', slot: 1 }, 1)).toEqual({
      group: 'none',
      slot: 0,
    })
  })

  it('stops at the top and bottom of the list', () => {
    expect(stepTarget(groups, 'p1', { group: 'Produce', slot: 0 }, -1)).toBeNull()
    expect(stepTarget(groups, 'n1', { group: 'none', slot: 0 }, 1)).toBeNull()
  })
})

describe('targets', () => {
  const groups = shown([item('a', 'Dairy', 0), item('b', 'Dairy', 1), item('c', null, 0)])

  it('finds where an item sits', () => {
    expect(originalTarget(groups, 'b')).toEqual({ group: 'Dairy', slot: 1 })
    expect(originalTarget(groups, 'zzz')).toBeNull()
  })

  it('clamps a target to the group', () => {
    expect(resolveTarget(groups, 'a', { group: 'Dairy', slot: 9 })).toEqual({
      group: 'Dairy',
      slot: 1,
    })
    expect(resolveTarget(groups, 'a', { group: 'Frozen', slot: 0 })).toEqual({
      group: 'Dairy',
      slot: 0,
    })
  })

  it('describes the place in Swedish', () => {
    expect(describeTarget(groups, 'a', { group: 'Dairy', slot: 1 }, { withCategory: true })).toBe(
      'plats 2 av 2 i Mejeri',
    )
    expect(describeTarget(groups, 'a', { group: 'none', slot: 0 }, { withCategory: true })).toBe(
      'plats 1 av 2 i Utan kategori',
    )
    expect(describeTarget(groups, 'a', { group: 'Dairy', slot: 0 }, { withCategory: false })).toBe(
      'plats 1 av 2',
    )
  })
})
