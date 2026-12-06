import { describe, expect, it } from 'vitest'
import type { MonthResponse } from '@/shared/api/types'
import { ids, monthDec2026 } from '@/test/msw/fixtures'
import { buildCopyCandidates, findSourceMonth } from './copyPlan'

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

describe('buildCopyCandidates', () => {
  it('lists incomes then expenses, all checked when every member participates', () => {
    const candidates = buildCopyCandidates(monthDec2026, [ids.erik, ids.anna])
    expect(candidates.map((c) => [c.kind, c.description, c.checked, c.disabled])).toEqual([
      ['income', 'Lön', true, false],
      ['income', 'Lön', true, false],
      ['expense', 'Hyra', true, false],
      ['expense', 'El', true, false],
      ['expense', 'Försäkring', true, false],
    ])
    expect(candidates[0]).toMatchObject({ key: ids.salaryErik, memberId: ids.erik, amount: 42000 })
  })

  it('disables and unchecks entries of members who are not participants', () => {
    const candidates = buildCopyCandidates(monthDec2026, [ids.erik])
    const anna = candidates.filter((c) => c.memberId === ids.anna)
    expect(anna).toHaveLength(2)
    expect(anna.every((c) => c.disabled && !c.checked)).toBe(true)
  })

  it('keeps edited amounts and unchecked state by key when participants change', () => {
    const first = buildCopyCandidates(monthDec2026, [ids.erik, ids.anna]).map((c) =>
      c.key === ids.rentErik
        ? { ...c, amount: 12500 }
        : c.key === ids.insuranceErik
          ? { ...c, checked: false }
          : c,
    )
    const next = buildCopyCandidates(monthDec2026, [ids.erik], first)
    expect(next.find((c) => c.key === ids.rentErik)?.amount).toBe(12500)
    expect(next.find((c) => c.key === ids.insuranceErik)?.checked).toBe(false)
    expect(next.find((c) => c.key === ids.salaryAnna)).toMatchObject({
      disabled: true,
      checked: false,
    })
  })

  it('re-checks an entry whose member becomes a participant again', () => {
    const removed = buildCopyCandidates(monthDec2026, [ids.erik])
    const back = buildCopyCandidates(monthDec2026, [ids.erik, ids.anna], removed)
    expect(back.find((c) => c.key === ids.salaryAnna)).toMatchObject({
      disabled: false,
      checked: true,
    })
  })
})
