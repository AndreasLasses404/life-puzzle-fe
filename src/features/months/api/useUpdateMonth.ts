import { useMutation, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { invalidateMonthsOn404 } from './invalidateMonthsOn404'
import { monthKeys } from './monthKeys'

export interface UpdateMonthInput {
  foodBudget: number
  participantIds: string[]
}

export function useUpdateMonth(householdId: string, monthId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async (body: UpdateMonthInput) =>
      unwrap(
        await api.PUT('/api/households/{householdId}/months/{monthId}', {
          params: { path: { householdId, monthId } },
          body,
        }),
      ),
    // Not returned, so the sheet closes right after the PUT. The list key prefixes the detail key.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) })
    },
    onError: (error: unknown) => invalidateMonthsOn404(queryClient, householdId, error),
  })
}
