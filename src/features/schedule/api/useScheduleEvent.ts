import { useQuery } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { scheduleKeys } from './scheduleKeys'

/** One event (the whole series), for the edit sheet. Pass `null` while no event is open. */
export function useScheduleEvent(householdId: string, eventId: string | null) {
  const api = useApi()
  return useQuery({
    queryKey: scheduleKeys.event(householdId, eventId ?? ''),
    enabled: eventId !== null,
    // The sheet edits a snapshot: no background refetch while it is open.
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/households/{householdId}/schedule-events/{scheduleEventId}', {
          params: { path: { householdId, scheduleEventId: eventId ?? '' } },
        }),
      ),
  })
}
