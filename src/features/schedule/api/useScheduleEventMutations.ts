import { useMutation, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import type { ScheduleEventBody } from '../domain/scheduleEventForm'
import { scheduleKeys } from './scheduleKeys'

/**
 * Not optimistic, and no realtime events exist for the schedule: every create, update and delete
 * refetches the household's schedule queries when it settles. Errors are left to the sheet
 * (field errors, 404), so the global error toast is off.
 */
function useScheduleMutation<TVariables, TData>(
  householdId: string,
  mutationFn: (variables: TVariables) => Promise<TData>,
  onSuccess?: (variables: TVariables) => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn,
    onSuccess: (_data, variables) => onSuccess?.(variables),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: scheduleKeys.all(householdId) })
    },
  })
}

export function useCreateScheduleEvent(householdId: string) {
  const api = useApi()
  return useScheduleMutation(householdId, async (body: ScheduleEventBody) =>
    unwrap(
      await api.POST('/api/households/{householdId}/schedule-events', {
        params: { path: { householdId } },
        body,
      }),
    ),
  )
}

export function useUpdateScheduleEvent(householdId: string) {
  const api = useApi()
  return useScheduleMutation(
    householdId,
    async ({ eventId, body }: { eventId: string; body: ScheduleEventBody }) =>
      unwrap(
        await api.PUT('/api/households/{householdId}/schedule-events/{scheduleEventId}', {
          params: { path: { householdId, scheduleEventId: eventId } },
          body,
        }),
      ),
  )
}

export function useDeleteScheduleEvent(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useScheduleMutation(
    householdId,
    async (eventId: string) =>
      unwrap(
        await api.DELETE('/api/households/{householdId}/schedule-events/{scheduleEventId}', {
          params: { path: { householdId, scheduleEventId: eventId } },
        }),
      ),
    // The event is gone: drop it so the open sheet does not refetch it (that would 404).
    (eventId) => queryClient.removeQueries({ queryKey: scheduleKeys.event(householdId, eventId) }),
  )
}
