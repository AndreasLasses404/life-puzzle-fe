import { describe, expect, it } from 'vitest'
import {
  formatMonthStatus,
  formatSettledDate,
  isSettled,
  MonthStatus,
  toMonthStatus,
} from './monthStatus'

const dec2026 = { year: 2026, month: 12 }

describe('toMonthStatus', () => {
  it('keeps known statuses and reads unknown ones as Open', () => {
    expect(toMonthStatus('New')).toBe(MonthStatus.New)
    expect(toMonthStatus('Open')).toBe(MonthStatus.Open)
    expect(toMonthStatus('Settled')).toBe(MonthStatus.Settled)
    expect(toMonthStatus('Weird')).toBe(MonthStatus.Open)
  })
})

describe('isSettled', () => {
  it('is true only for Settled', () => {
    expect(isSettled('Settled')).toBe(true)
    expect(isSettled('Open')).toBe(false)
    expect(isSettled('New')).toBe(false)
  })
})

describe('formatSettledDate', () => {
  it('shows day and long month name without the year in the same year', () => {
    expect(formatSettledDate('2026-12-05T12:00:00Z', dec2026)).toBe('5 december')
  })

  it('appends the year when it differs from the month year', () => {
    expect(formatSettledDate('2027-01-05T12:00:00Z', dec2026)).toBe('5 januari 2027')
    expect(formatSettledDate('2025-11-20T12:00:00Z', dec2026)).toBe('20 november 2025')
  })
})

describe('formatMonthStatus', () => {
  it('labels New and Open', () => {
    expect(formatMonthStatus('New', null, dec2026)).toBe('Ny')
    expect(formatMonthStatus('Open', null, dec2026)).toBe('Öppen')
  })

  it('labels Settled with the date', () => {
    expect(formatMonthStatus('Settled', '2026-12-05T12:00:00Z', dec2026)).toBe(
      'Avräknad 5 december',
    )
  })

  it('falls back to plain "Avräknad" without a date', () => {
    expect(formatMonthStatus('Settled', null, dec2026)).toBe('Avräknad')
  })
})
