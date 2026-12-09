import {
  addDays,
  formatLocalDate,
  parseLocalDate,
  startOfDay,
  startOfWeek,
} from '@/shared/domain/localDateTime'

export type ScheduleView = 'vecka' | 'dag'

export const DATE_PARAM = 'datum'
export const VIEW_PARAM = 'vy'

/** `?vy=`: 'vecka' or 'dag'; anything else is the week view. */
export function parseView(value: string | null): ScheduleView {
  return value === 'dag' ? 'dag' : 'vecka'
}

/** `?datum=YYYY-MM-DD`; a missing or invalid value is `today`. */
export function parseDateParam(value: string | null, today: Date): Date {
  return (value ? parseLocalDate(value) : null) ?? startOfDay(today)
}

/** Search string of a schedule URL (`datum` and `vy`), with the leading `?`. */
export function scheduleSearch(date: Date, view: ScheduleView): string {
  return `?${DATE_PARAM}=${formatLocalDate(date)}&${VIEW_PARAM}=${view}`
}

/** The date one step before or after `date`: a week in the week view, a day in the day view. */
export function stepDate(date: Date, view: ScheduleView, direction: -1 | 1): Date {
  return addDays(date, direction * (view === 'vecka' ? 7 : 1))
}

const dayHeading = new Intl.DateTimeFormat('sv-SE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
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

/** What the page shows: '7 dec – 13 dec 2026' for a week, 'onsdag 9 december' for a day. */
export function formatRangeTitle(date: Date, view: ScheduleView): string {
  if (view === 'dag') return formatDayHeading(date)
  const monday = startOfWeek(date)
  return `${dayMonth.format(monday)} – ${dayMonthYear.format(addDays(monday, 6))}`
}
