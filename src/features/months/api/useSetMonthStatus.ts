import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { MonthStatus } from '../domain/monthStatus'
import { invalidateMonthsOn404 } from './invalidateMonthsOn404'
import { monthKeys } from './monthKeys'

export type SettableMonthStatus = typeof MonthStatus.Settled | typeof MonthStatus.Open

export function useSetMonthStatus(householdId: string, monthId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (status: SettableMonthStatus) =>
      unwrap(
        await api.PUT('/api/households/{householdId}/months/{monthId}/status', {
          params: { path: { householdId, monthId } },
          body: { status },
        }),
      ),
    // The list key prefixes the detail key.
    onSuccess: (_data, status) => {
      void queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) })
      toast.success(
        status === MonthStatus.Settled ? 'Månaden är avräknad' : 'Månaden är öppen igen',
      )
    },
    onError: (error: unknown) => invalidateMonthsOn404(queryClient, householdId, error),
  })
}
