import { describe, expect, it } from 'vitest'
import {
  addMonths,
  compareYearMonth,
  currentYearMonth,
  formatYearMonth,
  formatYearMonthTitle,
  fromRouteParam,
  monthName,
  toRouteParam,
} from './yearMonth'

describe('currentYearMonth', () => {
  it('returns the year and month of the given date', () => {
    expect(currentYearMonth(new Date(2026, 11, 3))).toEqual({ year: 2026, month: 12 })
  })
})

describe('addMonths', () => {
  it('moves back across a year boundary', () => {
    expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 })
  })

  it('moves forward across a year boundary', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
  })

  it('handles deltas larger than a year', () => {
    expect(addMonths({ year: 2026, month: 3 }, -15)).toEqual({ year: 2024, month: 12 })
  })
})

describe('compareYearMonth', () => {
  it('orders by year then month', () => {
    expect(compareYearMonth({ year: 2026, month: 1 }, { year: 2026, month: 2 })).toBeLessThan(0)
    expect(compareYearMonth({ year: 2027, month: 1 }, { year: 2026, month: 12 })).toBeGreaterThan(0)
    expect(compareYearMonth({ year: 2026, month: 5 }, { year: 2026, month: 5 })).toBe(0)
  })
})

describe('route params', () => {
  it('serializes to YYYY-MM', () => {
    expect(toRouteParam({ year: 2026, month: 12 })).toBe('2026-12')
  })

  it('parses a valid YYYY-MM', () => {
    expect(fromRouteParam('2026-12')).toEqual({ year: 2026, month: 12 })
  })

  it.each(['2026-13', 'abc', '2026-0', '2026-00'])('returns null for %j', (input) => {
    expect(fromRouteParam(input)).toBeNull()
  })
})

describe('formatting', () => {
  it('formats as lowercase Swedish month and year', () => {
    expect(formatYearMonth({ year: 2026, month: 12 })).toBe('december 2026')
  })

  it('formats a capitalized title', () => {
    expect(formatYearMonthTitle({ year: 2026, month: 12 })).toBe('December 2026')
  })

  it('returns the lowercase Swedish month name', () => {
    expect(monthName(12)).toBe('december')
    expect(monthName(1)).toBe('januari')
  })
})
