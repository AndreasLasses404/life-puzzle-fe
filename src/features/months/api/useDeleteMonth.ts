import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { invalidateMonthsOn404 } from './invalidateMonthsOn404'
import { monthKeys } from './monthKeys'

export function useDeleteMonth(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (monthId: string) =>
      unwrap(
        await api.DELETE('/api/households/{householdId}/months/{monthId}', {
          params: { path: { householdId, monthId } },
        }),
      ),
    onSuccess: (_data, monthId) => {
      // Drop the detail first so it is not refetched (it would 404); the list refetch then shows the missing month.
      queryClient.removeQueries({ queryKey: monthKeys.detail(householdId, monthId) })
      void queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) })
      toast.success('Månaden togs bort')
    },
    onError: (error: unknown) => invalidateMonthsOn404(queryClient, householdId, error),
  })
}
