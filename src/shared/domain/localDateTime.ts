/**
 * Local ("naive") dates and date-times, as the schedule API speaks them: `YYYY-MM-DD` and
 * `YYYY-MM-DDTHH:mm:ss` with no offset. Everything here works in the device's local time zone.
 *
 * Never use `new Date('YYYY-MM-DD')` (parsed as UTC) or `toISOString()` (converts to UTC): both
 * shift the date near midnight. Dates are built from parts and formatted from parts instead.
 */

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?/
const TIME_PATTERN = /^(\d{2}):(\d{2})$/

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** A date at local midnight, or null when the parts do not form a real calendar date. */
function buildDate(y: number, m: number, d: number, h = 0, min = 0, s = 0): Date | null {
  const date = new Date(y, m - 1, d, h, min, s)
  // `new Date(y, …)` maps years 0–99 to 1900+; setFullYear keeps the year as written.
  date.setFullYear(y)
  const ok =
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d &&
    h >= 0 &&
    h < 24 &&
    min >= 0 &&
    min < 60 &&
    s >= 0 &&
    s < 60
  return ok ? date : null
}

/** `YYYY-MM-DD` → local midnight; null when malformed or not a real date. */
export function parseLocalDate(value: string): Date | null {
  const match = DATE_PATTERN.exec(value)
  if (!match) return null
  return buildDate(Number(match[1]), Number(match[2]), Number(match[3]))
}

/**
 * `YYYY-MM-DDTHH:mm[:ss]` → local date-time. A trailing `Z` or offset is ignored (the value is
 * read as the wall-clock time it shows). Null when malformed.
 */
export function parseLocalDateTime(value: string): Date | null {
  const match = DATE_TIME_PATTERN.exec(value)
  if (!match) return null
  return buildDate(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6] ?? 0),
  )
}

/** `HH:mm` → minutes after midnight; null when malformed. */
export function parseTime(value: string): number | null {
  const match = TIME_PATTERN.exec(value)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  return h < 24 && m < 60 ? h * 60 + m : null
}

export function formatLocalDate(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** `HH:mm` of the local time. */
export function formatLocalTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** `YYYY-MM-DDTHH:mm:ss`, local time, no `Z` and no offset. */
export function formatLocalDateTime(date: Date): string {
  return `${formatLocalDate(date)}T${formatLocalTime(date)}:${pad(date.getSeconds())}`
}

/** Local midnight of the day `date` falls on. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** `date` moved by whole calendar days, time of day kept (also across daylight-saving changes). */
export function addDays(date: Date, days: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  )
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** Monday 00:00 of the week `date` is in (weeks run Monday–Sunday). */
export function startOfWeek(date: Date): Date {
  const sinceMonday = (date.getDay() + 6) % 7
  return addDays(startOfDay(date), -sinceMonday)
}

/** The 7 days Monday–Sunday of the week `date` is in, each at local midnight. */
export function weekDays(date: Date): Date[] {
  const monday = startOfWeek(date)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** Monday and Sunday of the week `date` is in, as `YYYY-MM-DD`. */
export function weekRange(date: Date): { from: string; to: string } {
  const monday = startOfWeek(date)
  return { from: formatLocalDate(monday), to: formatLocalDate(addDays(monday, 6)) }
}

/** English weekday names, Monday first; the API's `repeatDays` values. */
export const weekdayNames = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const
export type WeekdayName = (typeof weekdayNames)[number]

/** Swedish short labels, in the same order as `weekdayNames`. */
export const weekdayShortLabels: Record<WeekdayName, string> = {
  Monday: 'Mån',
  Tuesday: 'Tis',
  Wednesday: 'Ons',
  Thursday: 'Tors',
  Friday: 'Fre',
  Saturday: 'Lör',
  Sunday: 'Sön',
}

/** Swedish long names, lower case, in the same order as `weekdayNames`. */
export const weekdayLongLabels: Record<WeekdayName, string> = {
  Monday: 'måndag',
  Tuesday: 'tisdag',
  Wednesday: 'onsdag',
  Thursday: 'torsdag',
  Friday: 'fredag',
  Saturday: 'lördag',
  Sunday: 'söndag',
}

/** English name of the weekday `date` falls on. */
export function weekdayNameOf(date: Date): WeekdayName {
  return weekdayNames[(date.getDay() + 6) % 7]
}
