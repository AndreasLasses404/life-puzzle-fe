import {
  addDays,
  formatLocalDate,
  parseLocalDate,
  startOfDay,
  startOfWeek,
} from '@/shared/domain/localDateTime'

export type ScheduleView = 'vecka' | 'dag' | 'manad'

export const DATE_PARAM = 'datum'
export const VIEW_PARAM = 'vy'

/** `?vy=`: 'vecka', 'dag' or 'manad'; anything else is the week view. */
export function parseView(value: string | null): ScheduleView {
  return value === 'dag' || value === 'manad' ? value : 'vecka'
}

/** `?datum=YYYY-MM-DD`; a missing or invalid value is `today`. */
export function parseDateParam(value: string | null, today: Date): Date {
  return (value ? parseLocalDate(value) : null) ?? startOfDay(today)
}

/** Search string of a schedule URL (`datum` and `vy`), with the leading `?`. */
export function scheduleSearch(date: Date, view: ScheduleView): string {
  return `?${DATE_PARAM}=${formatLocalDate(date)}&${VIEW_PARAM}=${view}`
}

/**
 * The date one step before or after `date`: a week in the week view, a day in the day view, a
 * calendar month in the month view (the day is clamped to the length of the target month).
 */
export function stepDate(date: Date, view: ScheduleView, direction: -1 | 1): Date {
  if (view === 'manad') {
    const month = date.getMonth() + direction
    const daysInTarget = new Date(date.getFullYear(), month + 1, 0).getDate()
    return new Date(date.getFullYear(), month, Math.min(date.getDate(), daysInTarget))
  }
  return addDays(date, direction * (view === 'vecka' ? 7 : 1))
}

/** Every day of the Monday–Sunday weeks that overlap the month `date` is in (28–42 days). */
export function monthGridDays(date: Date): Date[] {
  const first = new Date(date.getFullYear(), date.getMonth(), 1)
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0)
  const start = startOfWeek(first)
  const end = addDays(startOfWeek(last), 6)
  const utc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  const count = Math.round((utc(end) - utc(start)) / 86_400_000) + 1
  return Array.from({ length: count }, (_, i) => addDays(start, i))
}

/** First and last day of the month grid, as `YYYY-MM-DD`. */
export function monthGridRange(date: Date): { from: string; to: string } {
  const days = monthGridDays(date)
  return { from: formatLocalDate(days[0]), to: formatLocalDate(days[days.length - 1]) }
}

const dayHeading = new Intl.DateTimeFormat('sv-SE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
const monthYear = new Intl.DateTimeFormat('sv-SE', { month: 'long', year: 'numeric' })
const dayMonth = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short' })
const dayMonthYear = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** 'måndag 7 december' */
export function formatDayHeading(date: Date): string {
  return dayHeading.format(date)
}

/**
 * What the page shows: '7 dec – 13 dec 2026' for a week, 'onsdag 9 december' for a day,
 * 'december 2026' for a month.
 */
export function formatRangeTitle(date: Date, view: ScheduleView): string {
  if (view === 'dag') return formatDayHeading(date)
  if (view === 'manad') return monthYear.format(date)
  const monday = startOfWeek(date)
  return `${dayMonth.format(monday)} – ${dayMonthYear.format(addDays(monday, 6))}`
}
