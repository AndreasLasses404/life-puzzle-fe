import { describe, expect, it } from 'vitest'
import {
  addDays,
  formatLocalDate,
  formatLocalDateTime,
  formatLocalTime,
  isSameDay,
  parseLocalDate,
  parseLocalDateTime,
  parseTime,
  startOfWeek,
  weekDays,
  weekRange,
  weekdayNameOf,
} from './localDateTime'

describe('parseLocalDate', () => {
  it('reads a date as local midnight, not UTC', () => {
    const date = parseLocalDate('2026-12-07')
    expect(date).not.toBeNull()
    expect(date?.getFullYear()).toBe(2026)
    expect(date?.getMonth()).toBe(11)
    expect(date?.getDate()).toBe(7)
    expect(date?.getHours()).toBe(0)
    expect(date?.getMinutes()).toBe(0)
  })

  it.each(['', '2026-1-7', '2026-13-01', '2026-02-30', '2026-12-07T10:00:00', 'idag'])(
    'rejects %j',
    (value) => {
      expect(parseLocalDate(value)).toBeNull()
    },
  )

  it('accepts 29 February only in leap years', () => {
    expect(parseLocalDate('2028-02-29')).not.toBeNull()
    expect(parseLocalDate('2027-02-29')).toBeNull()
  })
})

describe('parseLocalDateTime', () => {
  it('reads the wall-clock time as shown, without a time zone shift', () => {
    const date = parseLocalDateTime('2026-12-07T23:30:00')
    expect(date?.getDate()).toBe(7)
    expect(date?.getHours()).toBe(23)
    expect(date?.getMinutes()).toBe(30)
  })

  it('accepts a missing seconds part and ignores fractions and a trailing Z', () => {
    expect(parseLocalDateTime('2026-12-07T08:05')?.getMinutes()).toBe(5)
    expect(parseLocalDateTime('2026-12-07T08:05:09.123')?.getSeconds()).toBe(9)
    expect(parseLocalDateTime('2026-12-07T00:00:00Z')?.getHours()).toBe(0)
  })

  it('rejects malformed values', () => {
    expect(parseLocalDateTime('2026-12-07')).toBeNull()
    expect(parseLocalDateTime('2026-12-07T24:00:00')).toBeNull()
    expect(parseLocalDateTime('2026-12-07T10:61:00')).toBeNull()
    expect(parseLocalDateTime('nonsense')).toBeNull()
  })
})

describe('parseTime', () => {
  it('gives minutes after midnight', () => {
    expect(parseTime('00:00')).toBe(0)
    expect(parseTime('08:30')).toBe(510)
    expect(parseTime('23:59')).toBe(1439)
  })
  it('rejects malformed times', () => {
    expect(parseTime('24:00')).toBeNull()
    expect(parseTime('8:30')).toBeNull()
    expect(parseTime('')).toBeNull()
  })
})

describe('formatting', () => {
  it('zero-pads the parts', () => {
    const date = new Date(2026, 0, 5, 7, 4, 9)
    expect(formatLocalDate(date)).toBe('2026-01-05')
    expect(formatLocalTime(date)).toBe('07:04')
    expect(formatLocalDateTime(date)).toBe('2026-01-05T07:04:09')
  })

  it('never adds Z or an offset, also at midnight', () => {
    expect(formatLocalDateTime(new Date(2026, 11, 7, 0, 0, 0))).toBe('2026-12-07T00:00:00')
    expect(formatLocalDateTime(new Date(2026, 5, 30, 23, 59, 59))).toBe('2026-06-30T23:59:59')
  })

  it('round-trips through parse', () => {
    for (const value of ['2026-03-29T01:30:00', '2026-10-25T23:59:00', '2026-12-31T00:00:00']) {
      expect(formatLocalDateTime(parseLocalDateTime(value)!)).toBe(value)
    }
    expect(formatLocalDate(parseLocalDate('2026-01-01')!)).toBe('2026-01-01')
  })
})

describe('weeks', () => {
  it('starts the week on Monday, also when the date is a Sunday', () => {
    // 2026-12-07 is a Monday, 2026-12-13 a Sunday.
    expect(formatLocalDate(startOfWeek(new Date(2026, 11, 7, 15)))).toBe('2026-12-07')
    expect(formatLocalDate(startOfWeek(new Date(2026, 11, 9)))).toBe('2026-12-07')
    expect(formatLocalDate(startOfWeek(new Date(2026, 11, 13, 23, 59)))).toBe('2026-12-07')
    expect(formatLocalDate(startOfWeek(new Date(2026, 11, 14)))).toBe('2026-12-14')
  })

  it('gives Monday to Sunday as the range', () => {
    expect(weekRange(new Date(2026, 11, 9))).toEqual({ from: '2026-12-07', to: '2026-12-13' })
    expect(weekRange(new Date(2026, 11, 13))).toEqual({ from: '2026-12-07', to: '2026-12-13' })
  })

  it('spans month and year boundaries', () => {
    expect(weekRange(new Date(2026, 11, 31))).toEqual({ from: '2026-12-28', to: '2027-01-03' })
    expect(weekRange(new Date(2026, 2, 1))).toEqual({ from: '2026-02-23', to: '2026-03-01' })
  })

  it('stays 7 days wide over the daylight-saving changes', () => {
    // Sweden: clocks move on 2026-03-29 and 2026-10-25.
    expect(weekRange(new Date(2026, 2, 29))).toEqual({ from: '2026-03-23', to: '2026-03-29' })
    expect(weekRange(new Date(2026, 9, 25))).toEqual({ from: '2026-10-19', to: '2026-10-25' })
    expect(weekDays(new Date(2026, 9, 22)).map(formatLocalDate)).toEqual([
      '2026-10-19',
      '2026-10-20',
      '2026-10-21',
      '2026-10-22',
      '2026-10-23',
      '2026-10-24',
      '2026-10-25',
    ])
  })

  it('lists 7 days at midnight', () => {
    const days = weekDays(new Date(2026, 11, 9, 13, 45))
    expect(days).toHaveLength(7)
    expect(days.every((d) => d.getHours() === 0 && d.getMinutes() === 0)).toBe(true)
  })
})

describe('addDays / isSameDay / weekdayNameOf', () => {
  it('moves by calendar days', () => {
    expect(formatLocalDate(addDays(new Date(2026, 11, 31), 1))).toBe('2027-01-01')
    expect(formatLocalDate(addDays(new Date(2026, 2, 1), -1))).toBe('2026-02-28')
    expect(formatLocalDate(addDays(new Date(2026, 2, 28), 2))).toBe('2026-03-30')
  })

  it('compares calendar days', () => {
    expect(isSameDay(new Date(2026, 11, 7, 0, 0), new Date(2026, 11, 7, 23, 59))).toBe(true)
    expect(isSameDay(new Date(2026, 11, 7), new Date(2026, 11, 8))).toBe(false)
  })

  it('names weekdays in English, Monday first', () => {
    expect(weekdayNameOf(new Date(2026, 11, 7))).toBe('Monday')
    expect(weekdayNameOf(new Date(2026, 11, 13))).toBe('Sunday')
    expect(weekdayNameOf(new Date(2026, 11, 9))).toBe('Wednesday')
  })
})
