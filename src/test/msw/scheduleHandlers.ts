import { http, HttpResponse } from 'msw'
import type { ScheduleEventResponse, ScheduleOccurrenceResponse } from '@/shared/api/types'
import {
  addDays,
  formatLocalDate,
  formatLocalDateTime,
  parseLocalDate,
  parseLocalDateTime,
  weekdayNameOf,
} from '@/shared/domain/localDateTime'
import { API_BASE_URL, ids } from './fixtures'
import { server } from './server'

let sequence = 0
const nextId = () => `eeeeeeee-eeee-4eee-8eee-${String(++sequence).padStart(12, '0')}`

interface EventBody {
  title: string
  memberId?: string | null
  start: string
  end: string
  isAllDay: boolean
  repeatDays?: string[] | null
  repeatUntil?: string | null
}

/** The occurrences of `event` that start on a day from `from` to `to` (inclusive, `YYYY-MM-DD`). */
export function expandEvent(
  event: ScheduleEventResponse,
  from: string,
  to: string,
): ScheduleOccurrenceResponse[] {
  const start = parseLocalDateTime(event.start)
  const end = parseLocalDateTime(event.end)
  const first = parseLocalDate(from)
  const last = parseLocalDate(to)
  if (!start || !end || !first || !last) return []
  const occurrence = (s: Date, e: Date): ScheduleOccurrenceResponse => ({
    scheduleEventId: event.id,
    title: event.title,
    memberId: event.memberId ?? null,
    isAllDay: event.isAllDay,
    start: formatLocalDateTime(s),
    end: formatLocalDateTime(e),
    isRecurring: event.repeatDays.length > 0,
  })
  if (event.repeatDays.length === 0) {
    const overlaps = start < addDays(last, 1) && end > first
    return overlaps ? [occurrence(start, end)] : []
  }
  const result: ScheduleOccurrenceResponse[] = []
  const length = end.getTime() - start.getTime()
  for (let day = first; day <= last; day = addDays(day, 1)) {
    const s = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      start.getHours(),
      start.getMinutes(),
    )
    const startsOnOrAfter = formatLocalDate(s) >= formatLocalDate(start)
    const beforeUntil = !event.repeatUntil || formatLocalDate(s) <= event.repeatUntil
    if (startsOnOrAfter && beforeUntil && event.repeatDays.includes(weekdayNameOf(s))) {
      result.push(occurrence(s, new Date(s.getTime() + length)))
    }
  }
  return result
}

/**
 * In-memory schedule of the fixture household: the list expands recurring events and pages like the
 * backend, and writes show in later reads. Returns the store, and every request body received.
 */
export function mockScheduleData(initial: ScheduleEventResponse[] = [], { pageSize = 100 } = {}) {
  const events: ScheduleEventResponse[] = structuredClone(initial)
  const listRequests: URL[] = []
  const bodies: { method: 'POST' | 'PUT'; body: EventBody }[] = []
  const base = `${API_BASE_URL}/api/households/${ids.household}/schedule-events`
  const find = (id: unknown) => events.find((e) => e.id === id)
  const notFound = () =>
    HttpResponse.json({ status: 404, errorCode: 'ScheduleEvent.NotFound' }, { status: 404 })
  const fromBody = (body: EventBody, event: Partial<ScheduleEventResponse> = {}) =>
    ({
      id: nextId(),
      householdId: ids.household,
      createdByMemberId: ids.erik,
      createdAtUtc: '2026-12-01T08:00:00Z',
      updatedAtUtc: null,
      ...event,
      title: body.title,
      memberId: body.memberId ?? null,
      start: body.start,
      end: body.end,
      isAllDay: body.isAllDay,
      repeatDays: body.repeatDays ?? [],
      repeatUntil: body.repeatUntil ?? null,
    }) satisfies ScheduleEventResponse

  server.use(
    http.get(base, ({ request }) => {
      const url = new URL(request.url)
      listRequests.push(url)
      const from = url.searchParams.get('from') ?? ''
      const to = url.searchParams.get('to') ?? ''
      const size = Number(url.searchParams.get('pageSize') ?? pageSize)
      const requested = Number(url.searchParams.get('page') ?? 1)
      const all = events
        .flatMap((e) => expandEvent(e, from, to))
        .sort((a, b) => a.start.localeCompare(b.start))
      const totalPages = Math.max(1, Math.ceil(all.length / size))
      return HttpResponse.json({
        items: all.slice((requested - 1) * size, requested * size),
        page: requested,
        pageSize: size,
        totalCount: all.length,
        totalPages,
      })
    }),
    http.post(base, async ({ request }) => {
      const body = (await request.json()) as EventBody
      bodies.push({ method: 'POST', body })
      const event = fromBody(body)
      events.push(event)
      return HttpResponse.json(event, { status: 201 })
    }),
    http.get(`${base}/:eventId`, ({ params }) => {
      const event = find(params.eventId)
      return event ? HttpResponse.json(event) : notFound()
    }),
    http.put(`${base}/:eventId`, async ({ params, request }) => {
      const index = events.findIndex((e) => e.id === params.eventId)
      if (index === -1) return notFound()
      const body = (await request.json()) as EventBody
      bodies.push({ method: 'PUT', body })
      events[index] = fromBody(body, { ...events[index], updatedAtUtc: '2026-12-02T08:00:00Z' })
      return HttpResponse.json(events[index])
    }),
    http.delete(`${base}/:eventId`, ({ params }) => {
      const index = events.findIndex((e) => e.id === params.eventId)
      if (index === -1) return notFound()
      events.splice(index, 1)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return { events, listRequests, bodies }
}
