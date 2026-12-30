import type { ScheduleOccurrenceResponse } from '@/shared/api/types'
import { isSameDay, parseLocalDateTime, startOfDay } from '@/shared/domain/localDateTime'
import { occurrencesOnDay } from './occurrences'

/** The axis shows 07:00–22:00 unless an event needs more. */
export const DEFAULT_AXIS_START = 7 * 60
export const DEFAULT_AXIS_END = 22 * 60
export const MINUTES_PER_DAY = 24 * 60
/** Very short events take this long when deciding whether two blocks overlap. */
export const MIN_BLOCK_MINUTES = 30

/** A timed occurrence cut to the selected day, in minutes after that day's midnight. */
export interface TimelineBlock {
  occurrence: ScheduleOccurrenceResponse
  startMin: number
  endMin: number
  /** Side-by-side position among overlapping blocks of the same column: 0-based. */
  lane: number
  /** How many lanes the overlapping group has. */
  lanes: number
}

export interface DayTimelineLayout {
  /** Axis range in minutes after midnight: whole hours. */
  axisStart: number
  axisEnd: number
  /** The hour of each label, from `axisStart` up to the last full hour before `axisEnd`. */
  hours: number[]
  /** Timed occurrences of the whole household (and of members that no longer exist). */
  household: TimelineBlock[]
  /** Timed occurrences per visible member; a key for every column, in column order. */
  byMember: Map<string, TimelineBlock[]>
  allDayHousehold: ScheduleOccurrenceResponse[]
  allDayByMember: Map<string, ScheduleOccurrenceResponse[]>
  /** Nothing at all is planned on the day. */
  isEmpty: boolean
}

/** Minutes after midnight of `day` that `moment` is at; clamped to 0 and 24 h at the day's edges. */
export function minutesIntoDay(moment: Date, day: Date): number {
  if (isSameDay(moment, day)) return moment.getHours() * 60 + moment.getMinutes()
  return moment.getTime() < startOfDay(day).getTime() ? 0 : MINUTES_PER_DAY
}

/** The part of a timed occurrence that falls on `day`; null when malformed. */
export function clipToDay(
  occurrence: ScheduleOccurrenceResponse,
  day: Date,
): { startMin: number; endMin: number } | null {
  const start = parseLocalDateTime(occurrence.start)
  if (!start) return null
  const end = parseLocalDateTime(occurrence.end) ?? start
  const startMin = minutesIntoDay(start, day)
  const endMin = Math.max(startMin, minutesIntoDay(end, day))
  return { startMin, endMin }
}

/** 07:00–22:00, widened to whole hours to include every range, within 00:00–24:00. */
export function axisRange(ranges: readonly { startMin: number; endMin: number }[]): {
  axisStart: number
  axisEnd: number
} {
  let axisStart = DEFAULT_AXIS_START
  let axisEnd = DEFAULT_AXIS_END
  for (const r of ranges) {
    axisStart = Math.min(axisStart, Math.floor(r.startMin / 60) * 60)
    // A zero-length event still needs room below its start.
    axisEnd = Math.max(axisEnd, Math.ceil(Math.max(r.endMin, r.startMin + 1) / 60) * 60)
  }
  return { axisStart: Math.max(0, axisStart), axisEnd: Math.min(MINUTES_PER_DAY, axisEnd) }
}

/** Distance from the axis start as a share of the axis, in percent. */
export function offsetPercent(minutes: number, axisStart: number, axisEnd: number): number {
  return ((minutes - axisStart) / (axisEnd - axisStart)) * 100
}

/** Length of a range as a share of the axis, in percent. */
export function heightPercent(
  startMin: number,
  endMin: number,
  axisStart: number,
  axisEnd: number,
) {
  return ((endMin - startMin) / (axisEnd - axisStart)) * 100
}

/**
 * Puts blocks that overlap in time side by side: each block gets a lane, and every block of an
 * overlapping group gets the group's lane count. Blocks that only touch do not overlap.
 */
export function assignLanes(
  ranges: readonly { occurrence: ScheduleOccurrenceResponse; startMin: number; endMin: number }[],
): TimelineBlock[] {
  const sorted = [...ranges].sort(
    (a, b) =>
      a.startMin - b.startMin ||
      b.endMin - a.endMin ||
      a.occurrence.title.localeCompare(b.occurrence.title, 'sv'),
  )
  const result: TimelineBlock[] = []
  let group: TimelineBlock[] = []
  let laneEnds: number[] = []
  let groupEnd = -1
  const closeGroup = () => {
    for (const block of group) block.lanes = laneEnds.length
    group = []
    laneEnds = []
  }
  for (const range of sorted) {
    if (range.startMin >= groupEnd) closeGroup()
    const end = Math.max(range.endMin, range.startMin + MIN_BLOCK_MINUTES)
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= range.startMin)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = end
    groupEnd = group.length === 0 ? end : Math.max(groupEnd, end)
    const block: TimelineBlock = { ...range, lane, lanes: 1 }
    group.push(block)
    result.push(block)
  }
  closeGroup()
  return result
}

interface Options {
  /** Members that have a column, in order. */
  columnIds: readonly string[]
  /** Every current member; an occurrence of anyone else is treated as a household one. */
  knownIds: readonly string[]
}

/** Lays out one day: the axis range, a block per timed occurrence and the all-day entries. */
export function buildDayTimeline(
  occurrences: readonly ScheduleOccurrenceResponse[],
  day: Date,
  { columnIds, knownIds }: Options,
): DayTimelineLayout {
  const columns = new Set(columnIds)
  const known = new Set(knownIds)
  const timedHousehold: {
    occurrence: ScheduleOccurrenceResponse
    startMin: number
    endMin: number
  }[] = []
  const timedByMember = new Map(columnIds.map((id) => [id, [] as typeof timedHousehold]))
  const allDayHousehold: ScheduleOccurrenceResponse[] = []
  const allDayByMember = new Map(columnIds.map((id) => [id, [] as ScheduleOccurrenceResponse[]]))

  for (const occurrence of occurrencesOnDay(occurrences, day)) {
    const owner = occurrence.memberId && known.has(occurrence.memberId) ? occurrence.memberId : null
    // A member without a column (filtered out) has nothing to show.
    if (owner && !columns.has(owner)) continue
    if (occurrence.isAllDay) {
      if (owner) allDayByMember.get(owner)?.push(occurrence)
      else allDayHousehold.push(occurrence)
      continue
    }
    const range = clipToDay(occurrence, day)
    if (!range) continue
    const entry = { occurrence, ...range }
    if (owner) timedByMember.get(owner)?.push(entry)
    else timedHousehold.push(entry)
  }

  const all = [...timedHousehold, ...[...timedByMember.values()].flat()]
  const { axisStart, axisEnd } = axisRange(all)
  const byMember = new Map(
    [...timedByMember].map(([id, entries]) => [id, assignLanes(entries)] as const),
  )
  const hasAllDay =
    allDayHousehold.length > 0 || [...allDayByMember.values()].some((list) => list.length > 0)
  return {
    axisStart,
    axisEnd,
    hours: Array.from({ length: (axisEnd - axisStart) / 60 }, (_, i) => axisStart / 60 + i),
    household: assignLanes(timedHousehold),
    byMember,
    allDayHousehold,
    allDayByMember,
    isEmpty: all.length === 0 && !hasAllDay,
  }
}

/** '07:00' for hour 7. */
export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}
