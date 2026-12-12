import { describe, expect, it } from 'vitest'
import { slotAt } from './dragSlot'
import {
  clampCategorySlot,
  describeCategorySlot,
  originalCategorySlot,
  planCategoryDrop,
  stepCategorySlot,
} from './groceryCategoryDrag'

const categories = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }))

describe('originalCategorySlot', () => {
  it('is the index of the category, null for an unknown one', () => {
    expect(originalCategorySlot(categories, 'c')).toBe(2)
    expect(originalCategorySlot(categories, 'x')).toBeNull()
  })
})

describe('clampCategorySlot', () => {
  it('offers only slots among the real categories, 0..n-1, never one after the last', () => {
    expect(clampCategorySlot(categories, 'b', -3)).toBe(0)
    expect(clampCategorySlot(categories, 'b', 2)).toBe(2)
    expect(clampCategorySlot(categories, 'b', 3)).toBe(3)
    expect(clampCategorySlot(categories, 'b', 4)).toBe(3)
    expect(clampCategorySlot(categories, 'b', 99)).toBe(3)
  })
})

describe('planCategoryDrop', () => {
  it('returns every category id in the new order', () => {
    expect(planCategoryDrop(categories, 'd', 0)).toEqual(['d', 'a', 'b', 'c'])
    expect(planCategoryDrop(categories, 'a', 3)).toEqual(['b', 'c', 'd', 'a'])
    expect(planCategoryDrop(categories, 'b', 2)).toEqual(['a', 'c', 'b', 'd'])
    expect(planCategoryDrop(categories, 'c', 0)).toEqual(['c', 'a', 'b', 'd'])
  })

  it('clamps a slot past the end to the last place', () => {
    expect(planCategoryDrop(categories, 'a', 40)).toEqual(['b', 'c', 'd', 'a'])
  })

  it('is null when the category stays in its place or is not on the list', () => {
    for (const [index, { id }] of categories.entries())
      expect(planCategoryDrop(categories, id, index)).toBeNull()
    expect(planCategoryDrop(categories, 'a', -1)).toBeNull()
    expect(planCategoryDrop(categories, 'd', 40)).toBeNull()
    expect(planCategoryDrop(categories, 'x', 1)).toBeNull()
  })

  it('keeps the ids a permutation of the list, so the endpoint accepts them', () => {
    for (const { id } of categories)
      for (let slot = 0; slot < categories.length; slot++)
        expect(
          [...(planCategoryDrop(categories, id, slot) ?? ['a', 'b', 'c', 'd'])].sort(),
        ).toEqual(['a', 'b', 'c', 'd'])
  })

  it('works with a single category', () => {
    expect(planCategoryDrop([{ id: 'a', name: 'A' }], 'a', 0)).toBeNull()
  })
})

describe('stepCategorySlot', () => {
  it('moves one place and stops at both ends', () => {
    expect(stepCategorySlot(categories, 'c', 2, -1)).toBe(1)
    expect(stepCategorySlot(categories, 'c', 2, 1)).toBe(3)
    expect(stepCategorySlot(categories, 'c', 0, -1)).toBeNull()
    expect(stepCategorySlot(categories, 'c', 3, 1)).toBeNull()
  })
})

describe('describeCategorySlot', () => {
  it('counts the place with the category itself', () => {
    expect(describeCategorySlot(categories, 'c', 2)).toBe('plats 3 av 4')
    expect(describeCategorySlot(categories, 'c', 0)).toBe('plats 1 av 4')
    expect(describeCategorySlot(categories, 'c', 9)).toBe('plats 4 av 4')
  })
})

describe('slotAt', () => {
  it('counts the midpoints above the pointer', () => {
    expect(slotAt([10, 30, 50], 5)).toBe(0)
    expect(slotAt([10, 30, 50], 30)).toBe(1)
    expect(slotAt([10, 30, 50], 31)).toBe(2)
    expect(slotAt([10, 30, 50], 500)).toBe(3)
    expect(slotAt([], 5)).toBe(0)
  })
})
