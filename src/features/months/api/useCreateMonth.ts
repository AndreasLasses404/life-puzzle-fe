import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import type { YearMonth } from '@/shared/domain/yearMonth'
import { monthKeys } from './monthKeys'

export interface CreateMonthInput {
  foodBudget: number
  participantIds: string[]
}

/** Plain POST /months: an empty month. A 409 AlreadyExists refetches the list and counts as done. */
export function useCreateMonth(householdId: string, ym: YearMonth) {
  const api = useApi()
  const queryClient = useQueryClient()
  const invalidateList = () =>
    queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) })

  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ foodBudget, participantIds }: CreateMonthInput) => {
      try {
        return unwrap(
          await api.POST('/api/households/{householdId}/months', {
            params: { path: { householdId } },
            body: { year: ym.year, month: ym.month, foodBudget, participantIds },
          }),
        )
      } catch (e) {
        if (e instanceof ApiError && e.errorCode === 'Month.AlreadyExists') return null
        throw e
      }
    },
    onSettled: () => invalidateList(),
  })
}
