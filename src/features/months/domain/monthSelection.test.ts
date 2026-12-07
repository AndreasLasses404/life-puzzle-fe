import { describe, expect, it } from 'vitest'
import type { MonthResponse } from '@/shared/api/types'
import { ids } from '@/test/msw/fixtures'
import { findSourceMonth, isNextMonth } from './monthSelection'

function month(year: number, m: number): MonthResponse {
  return {
    id: `${year}-${m}`,
    householdId: ids.household,
    year,
    month: m,
    foodBudget: 0,
    participantIds: [],
    status: 'Open',
    createdAtUtc: '2026-01-01T00:00:00Z',
    updatedAtUtc: null,
  }
}

describe('findSourceMonth', () => {
  const target = { year: 2027, month: 1 }

  it('picks the latest month before the target', () => {
    expect(findSourceMonth([month(2026, 12), month(2026, 11)], target)?.id).toBe('2026-12')
    expect(findSourceMonth([month(2026, 11), month(2026, 12)], target)?.id).toBe('2026-12')
  })

  it('falls back to an older month when the previous one is missing', () => {
    expect(findSourceMonth([month(2026, 10)], target)?.id).toBe('2026-10')
  })

  it('returns null without months', () => {
    expect(findSourceMonth([], target)).toBeNull()
  })

  it('ignores the target itself and later months', () => {
    expect(findSourceMonth([month(2027, 1), month(2027, 2)], target)).toBeNull()
    expect(findSourceMonth([month(2027, 2), month(2026, 9)], target)?.id).toBe('2026-9')
  })
})

describe('isNextMonth', () => {
  const target = { year: 2027, month: 1 }

  it('is true when the target is the latest month + 1, across a year boundary', () => {
    expect(isNextMonth([month(2026, 11), month(2026, 12)], target)).toBe(true)
    expect(isNextMonth([month(2026, 12), month(2026, 11)], target)).toBe(true)
  })

  it('is false without months, with a gap, or when the target is not after the latest', () => {
    expect(isNextMonth([], target)).toBe(false)
    expect(isNextMonth([month(2026, 11)], target)).toBe(false)
    expect(isNextMonth([month(2026, 12), month(2027, 1)], target)).toBe(false)
    expect(isNextMonth([month(2027, 3)], target)).toBe(false)
  })
})
