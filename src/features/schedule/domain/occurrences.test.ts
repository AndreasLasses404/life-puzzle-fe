import { describe, expect, it } from 'vitest'
import type { ScheduleOccurrenceResponse } from '@/shared/api/types'
import { ids } from '@/test/msw/fixtures'
import { filterByMembers, formatOccurrenceTime, occurrencesOnDay } from './occurrences'

const occ = (
  title: string,
  memberId: string | null,
  start: string,
  end: string,
  isAllDay = false,
): ScheduleOccurrenceResponse => ({
  scheduleEventId: `id-${title}`,
  title,
  memberId,
  isAllDay,
  start,
  end,
  isRecurring: false,
})

const erik = occ('Erik', ids.erik, '2026-12-09T09:00:00', '2026-12-09T10:00:00')
const anna = occ('Anna', ids.anna, '2026-12-09T08:00:00', '2026-12-09T09:00:00')
const family = occ('Familj', null, '2026-12-09T18:00:00', '2026-12-09T19:00:00')

describe('filterByMembers', () => {
  const all = [erik, anna, family]

  it('keeps everything when nobody is selected (Alla)', () => {
    expect(filterByMembers(all, [])).toEqual(all)
  })

  it('keeps household-wide occurrences and those of the selected members', () => {
    expect(filterByMembers(all, [ids.erik])).toEqual([erik, family])
    expect(filterByMembers(all, [ids.erik, ids.anna])).toEqual(all)
  })

  it('treats a missing memberId like null', () => {
    const noMember = { ...family, memberId: undefined }
    expect(filterByMembers([noMember, erik], [ids.anna])).toEqual([noMember])
  })

  it('does not change its input', () => {
    const input = [erik, anna]
    filterByMembers(input, [ids.erik])
    expect(input).toEqual([erik, anna])
  })
})

describe('occurrencesOnDay', () => {
  const day = new Date(2026, 11, 9)

  it('puts all-day first, then the rest by start time', () => {
    const allDay = occ('Heldag', null, '2026-12-09T00:00:00', '2026-12-10T00:00:00', true)
    const late = occ('Sent', ids.erik, '2026-12-09T20:00:00', '2026-12-09T21:00:00')
    expect(occurrencesOnDay([late, erik, allDay, anna], day).map((o) => o.title)).toEqual([
      'Heldag',
      'Anna',
      'Erik',
      'Sent',
    ])
  })

  it('breaks ties by title', () => {
    const b = occ('B', null, '2026-12-09T09:00:00', '2026-12-09T10:00:00')
    const a = occ('A', null, '2026-12-09T09:00:00', '2026-12-09T10:00:00')
    expect(occurrencesOnDay([b, a], day).map((o) => o.title)).toEqual(['A', 'B'])
  })

  it('leaves out other days, and an occurrence ending exactly at midnight', () => {
    const before = occ('Igår', null, '2026-12-08T22:00:00', '2026-12-09T00:00:00')
    const after = occ('Imorgon', null, '2026-12-10T00:00:00', '2026-12-10T01:00:00')
    expect(occurrencesOnDay([before, after, erik], day).map((o) => o.title)).toEqual(['Erik'])
  })

  it('shows a multi-day occurrence on every day it covers', () => {
    const trip = occ('Resa', null, '2026-12-08T00:00:00', '2026-12-11T00:00:00', true)
    for (const d of [8, 9, 10]) {
      expect(occurrencesOnDay([trip], new Date(2026, 11, d))).toHaveLength(1)
    }
    expect(occurrencesOnDay([trip], new Date(2026, 11, 11))).toHaveLength(0)
    expect(occurrencesOnDay([trip], new Date(2026, 11, 7))).toHaveLength(0)
  })

  it('shows an occurrence that runs past midnight on both days', () => {
    const night = occ('Fest', null, '2026-12-09T22:00:00', '2026-12-10T01:00:00')
    expect(occurrencesOnDay([night], day)).toHaveLength(1)
    expect(occurrencesOnDay([night], new Date(2026, 11, 10))).toHaveLength(1)
  })
})

describe('formatOccurrenceTime', () => {
  it('says Heldag for all-day occurrences', () => {
    expect(
      formatOccurrenceTime(occ('x', null, '2026-12-09T00:00:00', '2026-12-10T00:00:00', true)),
    ).toBe('Heldag')
  })

  it('gives the time range of a timed occurrence', () => {
    expect(formatOccurrenceTime(erik)).toBe('09:00–10:00')
  })

  it('names the end day when it differs', () => {
    expect(
      formatOccurrenceTime(occ('x', null, '2026-12-09T22:00:00', '2026-12-10T01:00:00')),
    ).toMatch(/^22:00–10 dec\.? 01:00$/)
  })
})
