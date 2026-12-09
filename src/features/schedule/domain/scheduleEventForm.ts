import { z } from 'zod'
import type { ScheduleEventResponse } from '@/shared/api/types'
import {
  addDays,
  formatLocalDate,
  formatLocalDateTime,
  formatLocalTime,
  parseLocalDate,
  parseLocalDateTime,
  parseTime,
  weekdayLongLabels,
  weekdayNameOf,
  weekdayNames,
  type WeekdayName,
} from '@/shared/domain/localDateTime'

export const TITLE_MAX_LENGTH = 200
const DAY_MS = 24 * 60 * 60 * 1000

/** What the event sheet edits. Dates are `YYYY-MM-DD`, times `HH:mm`; `memberId` '' is the whole household. */
export interface ScheduleEventFormValues {
  title: string
  memberId: string
  isAllDay: boolean
  startDate: string
  startTime: string
  /** All-day: the inclusive last day ("Till och med"). Timed: the day the event ends. */
  endDate: string
  /** Ignored when all-day. */
  endTime: string
  repeatDays: WeekdayName[]
  /** '' = no end date. */
  repeatUntil: string
}

export const scheduleEventSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Ange en titel')
      .max(TITLE_MAX_LENGTH, `Högst ${TITLE_MAX_LENGTH} tecken`),
    memberId: z.string(),
    isAllDay: z.boolean(),
    startDate: z.string(),
    startTime: z.string(),
    endDate: z.string(),
    endTime: z.string(),
    repeatDays: z.array(z.enum(weekdayNames)),
    repeatUntil: z.string(),
  })
  .superRefine((values, ctx) => {
    const fail = (path: keyof ScheduleEventFormValues, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message })

    const startDay = parseLocalDate(values.startDate)
    const endDay = parseLocalDate(values.endDate)
    if (!startDay) fail('startDate', 'Ange ett startdatum')
    if (!endDay) fail('endDate', 'Ange ett slutdatum')
    if (!values.isAllDay) {
      if (parseTime(values.startTime) === null) fail('startTime', 'Ange en starttid')
      if (parseTime(values.endTime) === null) fail('endTime', 'Ange en sluttid')
    }

    const range = resolveRange(values)
    if (range) {
      if (range.end.getTime() <= range.start.getTime()) {
        fail(
          'endDate',
          values.isAllDay
            ? 'Slutdatumet får inte vara före startdatumet'
            : 'Sluttiden måste vara efter starttiden',
        )
      } else if (values.repeatDays.length > 0 && wallClockMs(range.start, range.end) > DAY_MS) {
        fail('endDate', 'En händelse som upprepas kan vara högst 24 timmar lång')
      }
    }
    if (startDay && values.repeatDays.length > 0) {
      const startWeekday = weekdayNameOf(startDay)
      if (!values.repeatDays.includes(startWeekday)) {
        fail(
          'repeatDays',
          `Upprepningen måste inkludera startdagen (${weekdayLongLabels[startWeekday]})`,
        )
      }
    }

    if (values.repeatUntil !== '') {
      const until = parseLocalDate(values.repeatUntil)
      if (values.repeatDays.length === 0) {
        fail('repeatUntil', 'Välj veckodagar för att kunna ange ett slutdatum för upprepningen')
      } else if (!until) {
        fail('repeatUntil', 'Ange ett giltigt datum')
      } else if (startDay && until.getTime() < startDay.getTime()) {
        fail('repeatUntil', 'Upprepningen kan inte sluta före startdatumet')
      }
    }
  })

/** Milliseconds between two local date-times as read off a wall clock (a daylight-saving hour does not count). */
function wallClockMs(a: Date, b: Date): number {
  const utc = (d: Date) =>
    Date.UTC(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      d.getHours(),
      d.getMinutes(),
      d.getSeconds(),
    )
  return utc(b) - utc(a)
}

/**
 * The event's start and end as the API sees them. An all-day event ends exclusively: the day
 * after the inclusive "Till och med" date, at 00:00. Null while the fields do not parse.
 */
export function resolveRange(
  values: Pick<
    ScheduleEventFormValues,
    'isAllDay' | 'startDate' | 'startTime' | 'endDate' | 'endTime'
  >,
): { start: Date; end: Date } | null {
  const startDay = parseLocalDate(values.startDate)
  const endDay = parseLocalDate(values.endDate)
  if (!startDay || !endDay) return null
  if (values.isAllDay) return { start: startDay, end: addDays(endDay, 1) }
  const startTime = parseTime(values.startTime)
  const endTime = parseTime(values.endTime)
  if (startTime === null || endTime === null) return null
  return {
    start: new Date(
      startDay.getFullYear(),
      startDay.getMonth(),
      startDay.getDate(),
      Math.floor(startTime / 60),
      startTime % 60,
    ),
    end: new Date(
      endDay.getFullYear(),
      endDay.getMonth(),
      endDay.getDate(),
      Math.floor(endTime / 60),
      endTime % 60,
    ),
  }
}

/** A blank form for a new event starting on `day`: 09:00–10:00, the whole household, no repeat. */
export function emptyEventForm(day: Date): ScheduleEventFormValues {
  const date = formatLocalDate(day)
  return {
    title: '',
    memberId: '',
    isAllDay: false,
    startDate: date,
    startTime: '09:00',
    endDate: date,
    endTime: '10:00',
    repeatDays: [],
    repeatUntil: '',
  }
}

/** Request body of POST and PUT (they share their shape). */
export interface ScheduleEventBody {
  title: string
  memberId: string | null
  start: string
  end: string
  isAllDay: boolean
  repeatDays: WeekdayName[]
  repeatUntil: string | null
}

/** Valid form values → request body. Dates have no `Z` or offset; weekdays are English names. */
export function toEventBody(values: ScheduleEventFormValues): ScheduleEventBody {
  const range = resolveRange(values)
  if (!range) throw new Error('toEventBody needs values that passed scheduleEventSchema')
  const repeatDays = weekdayNames.filter((day) => values.repeatDays.includes(day))
  return {
    title: values.title.trim(),
    memberId: values.memberId === '' ? null : values.memberId,
    start: formatLocalDateTime(range.start),
    end: formatLocalDateTime(range.end),
    isAllDay: values.isAllDay,
    repeatDays,
    repeatUntil: repeatDays.length > 0 && values.repeatUntil !== '' ? values.repeatUntil : null,
  }
}

/** A loaded event → form values. An all-day event's exclusive end becomes the inclusive last day. */
export function fromEvent(event: ScheduleEventResponse): ScheduleEventFormValues {
  const start = parseLocalDateTime(event.start) ?? new Date()
  const end = parseLocalDateTime(event.end) ?? start
  const startDate = formatLocalDate(start)
  let endDate = formatLocalDate(end)
  if (event.isAllDay) {
    const lastDay = formatLocalDate(addDays(end, -1))
    endDate = lastDay < startDate ? startDate : lastDay
  }
  return {
    title: event.title,
    memberId: event.memberId ?? '',
    isAllDay: event.isAllDay,
    startDate,
    startTime: event.isAllDay ? '09:00' : formatLocalTime(start),
    endDate,
    endTime: event.isAllDay ? '10:00' : formatLocalTime(end),
    repeatDays: weekdayNames.filter((day) => event.repeatDays.includes(day)),
    repeatUntil: event.repeatUntil ?? '',
  }
}

/** Form fields an API validation error can land on; `start` and `end` map to the date fields. */
export type ErrorField =
  'title' | 'startDate' | 'endDate' | 'memberId' | 'repeatDays' | 'repeatUntil'

const apiFieldToFormField: Record<string, ErrorField> = {
  title: 'title',
  start: 'startDate',
  end: 'endDate',
  memberid: 'memberId',
  repeatdays: 'repeatDays',
  repeatuntil: 'repeatUntil',
}

/**
 * Sorts a 400's `fieldErrors` into the form fields they belong to (keys match case-insensitively,
 * ignoring a path prefix and index) and tells whether any key was left over.
 */
export function mapFieldErrors(fieldErrors: Record<string, string[]> | undefined): {
  fields: Partial<Record<ErrorField, string>>
  hasUnmatched: boolean
} {
  const fields: Partial<Record<ErrorField, string>> = {}
  let hasUnmatched = false
  for (const [key, messages] of Object.entries(fieldErrors ?? {})) {
    const name =
      key
        .replace(/\[\d*\]$/, '')
        .split('.')
        .pop()
        ?.toLowerCase() ?? ''
    const field = Object.hasOwn(apiFieldToFormField, name) ? apiFieldToFormField[name] : undefined
    if (field && messages.length > 0) {
      fields[field] = [fields[field], ...messages].filter(Boolean).join(' ')
    } else if (!field) {
      hasUnmatched = true
    }
  }
  return { fields, hasUnmatched }
}
