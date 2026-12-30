import { describe, expect, it } from 'vitest'
import type { ScheduleOccurrenceResponse } from '@/shared/api/types'
import {
  assignLanes,
  axisRange,
  buildDayTimeline,
  clipToDay,
  formatHour,
  heightPercent,
  minutesIntoDay,
  offsetPercent,
} from './dayTimeline'

const day = new Date(2026, 11, 9)
const erik = 'erik'
const anna = 'anna'

function occ(
  title: string,
  memberId: string | null,
  start: string,
  end: string,
  extra: Partial<ScheduleOccurrenceResponse> = {},
): ScheduleOccurrenceResponse {
  return {
    scheduleEventId: `id-${title}`,
    title,
    memberId,
    start,
    end,
    isAllDay: false,
    isRecurring: false,
    ...extra,
  }
}

const options = { columnIds: [erik, anna], knownIds: [erik, anna] }

describe('minutesIntoDay and clipToDay', () => {
  it('reads the wall-clock minutes on the day', () => {
    expect(minutesIntoDay(new Date(2026, 11, 9, 9, 30), day)).toBe(570)
  })

  it('cuts an event that began earlier to 00:00 and one that runs on to 24:00', () => {
    const night = occ('Natt', erik, '2026-12-08T22:00:00', '2026-12-09T02:00:00')
    expect(clipToDay(night, day)).toEqual({ startMin: 0, endMin: 120 })
    const late = occ('Sent', erik, '2026-12-09T22:00:00', '2026-12-10T03:00:00')
    expect(clipToDay(late, day)).toEqual({ startMin: 1320, endMin: 1440 })
  })

  it('returns null for a malformed start', () => {
    expect(clipToDay(occ('x', erik, 'nonsense', 'nonsense'), day)).toBeNull()
  })
})

describe('axisRange', () => {
  it('is 07:00–22:00 by default', () => {
    expect(axisRange([])).toEqual({ axisStart: 420, axisEnd: 1320 })
    expect(axisRange([{ startMin: 540, endMin: 600 }])).toEqual({ axisStart: 420, axisEnd: 1320 })
    expect(axisRange([{ startMin: 420, endMin: 1320 }])).toEqual({ axisStart: 420, axisEnd: 1320 })
  })

  it('extends to whole hours that include an early start or a late end', () => {
    expect(axisRange([{ startMin: 330, endMin: 400 }]).axisStart).toBe(300)
    expect(axisRange([{ startMin: 1290, endMin: 1350 }]).axisEnd).toBe(1380)
  })

  it('is cut to 00:00–24:00', () => {
    expect(axisRange([{ startMin: 0, endMin: 1440 }])).toEqual({ axisStart: 0, axisEnd: 1440 })
  })

  it('leaves room for an event of no length at the end of the axis', () => {
    expect(axisRange([{ startMin: 1320, endMin: 1320 }]).axisEnd).toBe(1380)
  })
})

describe('offsetPercent and heightPercent', () => {
  it('are proportional to the time on the axis', () => {
    expect(offsetPercent(420, 420, 1320)).toBe(0)
    expect(offsetPercent(870, 420, 1320)).toBe(50)
    expect(offsetPercent(1320, 420, 1320)).toBe(100)
    expect(heightPercent(540, 630, 420, 1320)).toBeCloseTo(10)
  })
})

describe('assignLanes', () => {
  const range = (title: string, startMin: number, endMin: number) => ({
    occurrence: occ(title, erik, '2026-12-09T00:00:00', '2026-12-09T00:00:00'),
    startMin,
    endMin,
  })
  const lanesOf = (blocks: ReturnType<typeof assignLanes>) =>
    blocks.map((b) => [b.occurrence.title, b.lane, b.lanes])

  it('gives a lone block the whole width', () => {
    expect(lanesOf(assignLanes([range('A', 540, 600)]))).toEqual([['A', 0, 1]])
  })

  it('puts overlapping blocks side by side', () => {
    expect(lanesOf(assignLanes([range('A', 540, 660), range('B', 600, 720)]))).toEqual([
      ['A', 0, 2],
      ['B', 1, 2],
    ])
  })

  it('does not split blocks that only touch, and reuses a lane that is free again', () => {
    expect(lanesOf(assignLanes([range('A', 540, 600), range('B', 600, 660)]))).toEqual([
      ['A', 0, 1],
      ['B', 0, 1],
    ])
    expect(
      lanesOf(assignLanes([range('A', 540, 720), range('B', 560, 600), range('C', 610, 650)])),
    ).toEqual([
      ['A', 0, 2],
      ['B', 1, 2],
      ['C', 1, 2],
    ])
  })

  it('counts lanes per group of overlaps', () => {
    const blocks = assignLanes([
      range('A', 540, 600),
      range('B', 550, 610),
      range('C', 560, 620),
      range('D', 800, 860),
    ])
    expect(lanesOf(blocks)).toEqual([
      ['A', 0, 3],
      ['B', 1, 3],
      ['C', 2, 3],
      ['D', 0, 1],
    ])
  })

  it('treats a very short block as taking some time', () => {
    expect(lanesOf(assignLanes([range('A', 540, 540), range('B', 550, 600)]))).toEqual([
      ['A', 0, 2],
      ['B', 1, 2],
    ])
  })
})

describe('buildDayTimeline', () => {
  it('has the default axis and hours 07–21 for events within 07:00–22:00', () => {
    const layout = buildDayTimeline(
      [occ('Tandläkare', erik, '2026-12-09T09:00:00', '2026-12-09T10:00:00')],
      day,
      options,
    )
    expect([layout.axisStart, layout.axisEnd]).toEqual([420, 1320])
    expect(layout.hours).toHaveLength(15)
    expect(formatHour(layout.hours[0])).toBe('07:00')
    expect(formatHour(layout.hours.at(-1)!)).toBe('21:00')
    expect(layout.isEmpty).toBe(false)
  })

  it('extends the axis for an early or late event', () => {
    const layout = buildDayTimeline(
      [
        occ('Tidigt', erik, '2026-12-09T05:30:00', '2026-12-09T06:30:00'),
        occ('Sent', anna, '2026-12-09T21:00:00', '2026-12-09T22:15:00'),
      ],
      day,
      options,
    )
    expect([layout.axisStart, layout.axisEnd]).toEqual([300, 1380])
    expect(layout.hours[0]).toBe(5)
    expect(layout.hours.at(-1)).toBe(22)
  })

  it('clips events across midnight to the day and the axis to the whole day', () => {
    const layout = buildDayTimeline(
      [
        occ('Natt', erik, '2026-12-08T22:00:00', '2026-12-09T02:00:00'),
        occ('Sen kväll', anna, '2026-12-09T23:00:00', '2026-12-10T06:00:00'),
      ],
      day,
      options,
    )
    expect([layout.axisStart, layout.axisEnd]).toEqual([0, 1440])
    expect(layout.byMember.get(erik)?.[0]).toMatchObject({ startMin: 0, endMin: 120 })
    expect(layout.byMember.get(anna)?.[0]).toMatchObject({ startMin: 1380, endMin: 1440 })
    expect(layout.hours).toHaveLength(24)
  })

  it('groups blocks by member in column order and lays overlaps out in lanes', () => {
    const layout = buildDayTimeline(
      [
        occ('A', erik, '2026-12-09T09:00:00', '2026-12-09T11:00:00'),
        occ('B', erik, '2026-12-09T10:00:00', '2026-12-09T12:00:00'),
        occ('C', anna, '2026-12-09T10:00:00', '2026-12-09T12:00:00'),
      ],
      day,
      options,
    )
    expect([...layout.byMember.keys()]).toEqual([erik, anna])
    expect(layout.byMember.get(erik)?.map((b) => [b.lane, b.lanes])).toEqual([
      [0, 2],
      [1, 2],
    ])
    expect(layout.byMember.get(anna)?.map((b) => [b.lane, b.lanes])).toEqual([[0, 1]])
  })

  it('treats an occurrence without a member, or of an unknown member, as household', () => {
    const layout = buildDayTimeline(
      [
        occ('Alla', null, '2026-12-09T09:00:00', '2026-12-09T10:00:00'),
        occ('Okänd', 'gone', '2026-12-09T11:00:00', '2026-12-09T12:00:00'),
        occ('Okänd heldag', 'gone', '2026-12-09T00:00:00', '2026-12-10T00:00:00', {
          isAllDay: true,
        }),
      ],
      day,
      options,
    )
    expect(layout.household.map((b) => b.occurrence.title)).toEqual(['Alla', 'Okänd'])
    expect(layout.allDayHousehold.map((o) => o.title)).toEqual(['Okänd heldag'])
    expect(layout.byMember.get(erik)).toEqual([])
  })

  it('shows household blocks even when only some members have a column', () => {
    const layout = buildDayTimeline(
      [
        occ('Alla', null, '2026-12-09T09:00:00', '2026-12-09T10:00:00'),
        occ('Annas', anna, '2026-12-09T09:00:00', '2026-12-09T10:00:00'),
      ],
      day,
      { columnIds: [erik], knownIds: [erik, anna] },
    )
    expect(layout.household).toHaveLength(1)
    expect([...layout.byMember.keys()]).toEqual([erik])
    expect(layout.byMember.get(erik)).toEqual([])
  })

  it('puts all-day occurrences in their own lists, not on the axis', () => {
    const layout = buildDayTimeline(
      [
        occ('Födelsedag', null, '2026-12-09T00:00:00', '2026-12-10T00:00:00', { isAllDay: true }),
        occ('Resa', erik, '2026-12-09T00:00:00', '2026-12-10T00:00:00', { isAllDay: true }),
      ],
      day,
      options,
    )
    expect(layout.allDayHousehold.map((o) => o.title)).toEqual(['Födelsedag'])
    expect(layout.allDayByMember.get(erik)?.map((o) => o.title)).toEqual(['Resa'])
    expect(layout.household).toEqual([])
    expect([layout.axisStart, layout.axisEnd]).toEqual([420, 1320])
    expect(layout.isEmpty).toBe(false)
  })

  it('is empty without occurrences on the day', () => {
    const layout = buildDayTimeline(
      [occ('Igår', erik, '2026-12-08T09:00:00', '2026-12-08T10:00:00')],
      day,
      options,
    )
    expect(layout.isEmpty).toBe(true)
    expect(layout.hours).toHaveLength(15)
  })
})
