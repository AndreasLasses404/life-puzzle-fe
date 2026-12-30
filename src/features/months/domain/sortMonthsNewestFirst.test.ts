import { describe, expect, it } from 'vitest'
import { sortMonthsNewestFirst } from './sortMonthsNewestFirst'

describe('sortMonthsNewestFirst', () => {
  it('sorts by year then month, newest first', () => {
    const months = [
      { year: 2026, month: 11 },
      { year: 2027, month: 1 },
      { year: 2026, month: 12 },
      { year: 2025, month: 12 },
    ]
    expect(sortMonthsNewestFirst(months)).toEqual([
      { year: 2027, month: 1 },
      { year: 2026, month: 12 },
      { year: 2026, month: 11 },
      { year: 2025, month: 12 },
    ])
  })

  it('does not mutate its input', () => {
    const months = [
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
    ]
    sortMonthsNewestFirst(months)
    expect(months[0]).toEqual({ year: 2026, month: 1 })
  })
})
