import { describe, expect, it } from 'vitest'
import { formatLocalDate } from '@/shared/domain/localDateTime'
import {
  formatRangeTitle,
  monthGridDays,
  monthGridRange,
  parseDateParam,
  parseView,
  scheduleSearch,
  stepDate,
} from './scheduleView'

const today = new Date(2026, 11, 9, 14, 30)

describe('parseView', () => {
  it('reads vecka, dag and manad', () => {
    expect(parseView('vecka')).toBe('vecka')
    expect(parseView('dag')).toBe('dag')
    expect(parseView('manad')).toBe('manad')
  })
  it('falls back to the week view', () => {
    expect(parseView(null)).toBe('vecka')
    expect(parseView('')).toBe('vecka')
    expect(parseView('månad')).toBe('vecka')
    expect(parseView('year')).toBe('vecka')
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
  it('moves a calendar month in the month view and clamps the day', () => {
    expect(formatLocalDate(stepDate(today, 'manad', 1))).toBe('2027-01-09')
    expect(formatLocalDate(stepDate(today, 'manad', -1))).toBe('2026-11-09')
    expect(formatLocalDate(stepDate(new Date(2027, 0, 31), 'manad', 1))).toBe('2027-02-28')
    expect(formatLocalDate(stepDate(new Date(2026, 2, 31), 'manad', -1))).toBe('2026-02-28')
    expect(formatLocalDate(stepDate(new Date(2028, 0, 31), 'manad', 1))).toBe('2028-02-29')
    expect(formatLocalDate(stepDate(new Date(2026, 11, 31), 'manad', 1))).toBe('2027-01-31')
    expect(formatLocalDate(stepDate(new Date(2027, 0, 15), 'manad', -1))).toBe('2026-12-15')
  })
})

describe('monthGridDays', () => {
  const span = (date: Date) => {
    const days = monthGridDays(date)
    return [days.length, formatLocalDate(days[0]), formatLocalDate(days[days.length - 1])]
  }
  it('runs from the Monday of the first week to the Sunday of the last', () => {
    expect(span(today)).toEqual([35, '2026-11-30', '2027-01-03'])
    const days = monthGridDays(today)
    expect(days[0].getDay()).toBe(1)
    expect(days[days.length - 1].getDay()).toBe(0)
  })
  it('has 4 rows when February starts on a Monday and 6 when a month spans six weeks', () => {
    expect(span(new Date(2027, 1, 10))).toEqual([28, '2027-02-01', '2027-02-28'])
    expect(span(new Date(2026, 7, 15))).toEqual([42, '2026-07-27', '2026-09-06'])
  })
  it('is the same for any day of the month', () => {
    expect(span(new Date(2026, 11, 1))).toEqual(span(new Date(2026, 11, 31)))
  })
  it('never exceeds the 62 days the backend accepts', () => {
    for (let m = 0; m < 24; m++) {
      expect(monthGridDays(new Date(2026, m, 1)).length).toBeLessThanOrEqual(42)
    }
  })
})

describe('monthGridRange', () => {
  it('gives the first and last grid day', () => {
    expect(monthGridRange(today)).toEqual({ from: '2026-11-30', to: '2027-01-03' })
  })
})

describe('scheduleSearch', () => {
  it('writes datum and vy', () => {
    expect(scheduleSearch(today, 'dag')).toBe('?datum=2026-12-09&vy=dag')
    expect(scheduleSearch(today, 'manad')).toBe('?datum=2026-12-09&vy=manad')
  })
})

describe('formatRangeTitle', () => {
  it('names the weekday in the day view', () => {
    expect(formatRangeTitle(today, 'dag')).toBe('onsdag 9 december')
  })
  it('spans Monday to Sunday in the week view', () => {
    expect(formatRangeTitle(today, 'vecka')).toMatch(/^7 dec\.? – 13 dec\.? 2026$/)
  })
  it('names month and year in the month view', () => {
    expect(formatRangeTitle(today, 'manad')).toBe('december 2026')
  })
})
