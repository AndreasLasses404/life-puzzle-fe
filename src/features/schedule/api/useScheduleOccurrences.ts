import { useQuery } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { ApiClient } from '@/shared/api/client'
import type { ScheduleOccurrenceResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { parseLocalDate, weekRange } from '@/shared/domain/localDateTime'
import { scheduleKeys } from './scheduleKeys'

/** The backend refuses a `from`–`to` range wider than this many days. */
export const MAX_RANGE_DAYS = 62
export const SCHEDULE_PAGE_SIZE = 100
/** Safety stop for a backend that never reports its last page. */
const MAX_PAGES = 50

/** Days from `from` to `to`, both included. */
function rangeDays(from: string, to: string): number {
  const a = parseLocalDate(from)
  const b = parseLocalDate(to)
  if (!a || !b) return Number.NaN
  const utc = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((utc(b) - utc(a)) / 86_400_000) + 1
}

/** Every occurrence from `from` to `to` (`YYYY-MM-DD`, at most 62 days): requests page after page until the last. */
export async function fetchAllOccurrences(
  api: ApiClient,
  householdId: string,
  from: string,
  to: string,
): Promise<ScheduleOccurrenceResponse[]> {
  const days = rangeDays(from, to)
  if (!(days >= 1 && days <= MAX_RANGE_DAYS)) {
    throw new Error(`The schedule range must be 1–${MAX_RANGE_DAYS} days, got ${from}–${to}`)
  }
  const items: ScheduleOccurrenceResponse[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const result = unwrap(
      await api.GET('/api/households/{householdId}/schedule-events', {
        params: {
          path: { householdId },
          query: { from, to, page, pageSize: SCHEDULE_PAGE_SIZE },
        },
      }),
    )
    items.push(...result.items)
    if (page >= result.totalPages) break
  }
  return items
}

/** Occurrences from `from` to `to`, all pages combined. */
export function useScheduleOccurrences(householdId: string, from: string, to: string) {
  const api = useApi()
  return useQuery({
    queryKey: scheduleKeys.occurrences(householdId, from, to),
    queryFn: () => fetchAllOccurrences(api, householdId, from, to),
  })
}

/** Occurrences of the Monday–Sunday week `date` is in. Week and day view (and Home) share this cache. */
export function useWeekOccurrences(householdId: string, date: Date) {
  const { from, to } = weekRange(date)
  return useScheduleOccurrences(householdId, from, to)
}
