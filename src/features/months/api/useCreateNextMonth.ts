import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import type { YearMonth } from '@/shared/domain/yearMonth'
import { isNextMonth } from '../domain/monthSelection'
import { monthKeys } from './monthKeys'
import { fetchMonths } from './useMonths'

/**
 * Creates `ym` as a copy of the latest month via POST /months/next. The server always creates
 * its latest + 1, so the list is refetched first and nothing is created unless `ym` is still that month.
 * The list is invalidated afterwards in every non-error outcome, so the page shows what exists now.
 */
export function useCreateNextMonth(householdId: string, ym: YearMonth) {
  const api = useApi()
  const queryClient = useQueryClient()

  return useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const months = await queryClient.fetchQuery({
        queryKey: monthKeys.list(householdId),
        staleTime: 0,
        queryFn: () => fetchMonths(api, householdId),
      })
      if (!isNextMonth(months, ym)) return null
      try {
        return unwrap(
          await api.POST('/api/households/{householdId}/months/next', {
            params: { path: { householdId } },
          }),
        )
      } catch (e) {
        // Created by someone else in the meantime: the refetch below shows it.
        if (e instanceof ApiError && e.errorCode === 'Month.AlreadyExists') return null
        throw e
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) }),
  })
}
