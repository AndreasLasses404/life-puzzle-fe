import { describe, expect, it } from 'vitest'
import { formatLocalDate } from '@/shared/domain/localDateTime'
import {
  formatRangeTitle,
  parseDateParam,
  parseView,
  scheduleSearch,
  stepDate,
} from './scheduleView'

const today = new Date(2026, 11, 9, 14, 30)

describe('parseView', () => {
  it('reads vecka and dag', () => {
    expect(parseView('vecka')).toBe('vecka')
    expect(parseView('dag')).toBe('dag')
  })
  it('falls back to the week view', () => {
    expect(parseView(null)).toBe('vecka')
    expect(parseView('manad')).toBe('vecka')
    expect(parseView('')).toBe('vecka')
  })
})

describe('parseDateParam', () => {
  it('reads a valid date', () => {
    expect(formatLocalDate(parseDateParam('2026-01-15', today))).toBe('2026-01-15')
  })
  it('falls back to today', () => {
    for (const value of [null, '', 'imorgon', '2026-13-01', '2026-02-30', '2026-1-5']) {
      expect(formatLocalDate(parseDateParam(value, today))).toBe('2026-12-09')
    }
  })
})

describe('stepDate', () => {
  it('moves a week in the week view and a day in the day view', () => {
    expect(formatLocalDate(stepDate(today, 'vecka', 1))).toBe('2026-12-16')
    expect(formatLocalDate(stepDate(today, 'vecka', -1))).toBe('2026-12-02')
    expect(formatLocalDate(stepDate(today, 'dag', 1))).toBe('2026-12-10')
    expect(formatLocalDate(stepDate(today, 'dag', -1))).toBe('2026-12-08')
  })
})

describe('scheduleSearch', () => {
  it('writes datum and vy', () => {
    expect(scheduleSearch(today, 'dag')).toBe('?datum=2026-12-09&vy=dag')
  })
})

describe('formatRangeTitle', () => {
  it('names the weekday in the day view', () => {
    expect(formatRangeTitle(today, 'dag')).toBe('onsdag 9 december')
  })
  it('spans Monday to Sunday in the week view', () => {
    expect(formatRangeTitle(today, 'vecka')).toMatch(/^7 dec\.? – 13 dec\.? 2026$/)
  })
})
