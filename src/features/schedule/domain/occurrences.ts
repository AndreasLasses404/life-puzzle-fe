import type { ScheduleOccurrenceResponse } from '@/shared/api/types'
import {
  addDays,
  formatLocalDate,
  formatLocalTime,
  parseLocalDateTime,
  startOfDay,
} from '@/shared/domain/localDateTime'

/**
 * Keeps occurrences for the whole household (`memberId` null) and for the selected members.
 * An empty selection means "Alla": nothing is filtered out.
 */
export function filterByMembers(
  occurrences: readonly ScheduleOccurrenceResponse[],
  selected: readonly string[],
): ScheduleOccurrenceResponse[] {
  if (selected.length === 0) return [...occurrences]
  return occurrences.filter((o) => !o.memberId || selected.includes(o.memberId))
}

interface Span {
  occurrence: ScheduleOccurrenceResponse
  start: Date
  end: Date
}

function spanOf(occurrence: ScheduleOccurrenceResponse): Span | null {
  const start = parseLocalDateTime(occurrence.start)
  if (!start) return null
  return { occurrence, start, end: parseLocalDateTime(occurrence.end) ?? start }
}

/**
 * The occurrences that take place on `day` (also those that began earlier or run past midnight):
 * all-day ones first, then the rest by start time, then by title.
 */
export function occurrencesOnDay(
  occurrences: readonly ScheduleOccurrenceResponse[],
  day: Date,
): ScheduleOccurrenceResponse[] {
  const dayStart = startOfDay(day)
  const dayEnd = addDays(dayStart, 1)
  return occurrences
    .map(spanOf)
    .filter((s): s is Span => s !== null)
    .filter(
      (s) =>
        s.start.getTime() < dayEnd.getTime() &&
        (s.end.getTime() > dayStart.getTime() || s.start.getTime() >= dayStart.getTime()),
    )
    .sort(
      (a, b) =>
        Number(b.occurrence.isAllDay) - Number(a.occurrence.isAllDay) ||
        a.start.getTime() - b.start.getTime() ||
        a.occurrence.title.localeCompare(b.occurrence.title, 'sv'),
    )
    .map((s) => s.occurrence)
}

const shortDate = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short' })

/**
 * 'Heldag' for all-day occurrences, else the time range ('09:00–10:30'). A range that ends on
 * another day names that day ('22:00–3 dec 01:00').
 */
export function formatOccurrenceTime(occurrence: ScheduleOccurrenceResponse): string {
  if (occurrence.isAllDay) return 'Heldag'
  const start = parseLocalDateTime(occurrence.start)
  const end = parseLocalDateTime(occurrence.end)
  if (!start) return ''
  if (!end) return formatLocalTime(start)
  const endTime =
    formatLocalDate(start) === formatLocalDate(end)
      ? formatLocalTime(end)
      : `${shortDate.format(end)} ${formatLocalTime(end)}`
  return `${formatLocalTime(start)}–${endTime}`
}
