import { describe, expect, it } from 'vitest'
import type { MonthEntryResponse } from '@/shared/api/types'
import { planIncomeSave, totalAmount } from './incomeSavePlan'

const income = (id: string, amount: number, createdAtUtc: string): MonthEntryResponse => ({
  id,
  monthId: 'm',
  memberId: 'a',
  description: `Inkomst ${id}`,
  amount,
  createdAtUtc,
  updatedAtUtc: null,
})

const newer = income('new', 100, '2026-12-02T08:00:00Z')
const older = income('old', 200, '2026-12-01T08:00:00Z')

describe('planIncomeSave', () => {
  it('creates "Lön" when there is no income yet', () => {
    expect(planIncomeSave([], 500)).toEqual([{ type: 'create', description: 'Lön', amount: 500 }])
  })

  it('updates the only entry', () => {
    expect(planIncomeSave([older], 500)).toEqual([{ type: 'update', entry: older, amount: 500 }])
  })

  it('updates the oldest of several entries and deletes the rest', () => {
    expect(planIncomeSave([newer, older], 500)).toEqual([
      { type: 'update', entry: older, amount: 500 },
      { type: 'delete', entry: newer },
    ])
  })

  it('deletes every entry for 0', () => {
    expect(planIncomeSave([newer, older], 0)).toEqual([
      { type: 'delete', entry: newer },
      { type: 'delete', entry: older },
    ])
  })

  it('does nothing when the total is unchanged', () => {
    expect(planIncomeSave([], 0)).toEqual([])
    expect(planIncomeSave([newer, older], 300)).toEqual([])
  })
})

describe('totalAmount', () => {
  it('sums without floating point noise', () => {
    expect(totalAmount([income('a', 0.1, 'x'), income('b', 0.2, 'y')])).toBe(0.3)
  })
})
