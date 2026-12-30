import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { addMonths, currentYearMonth, type YearMonth } from '@/shared/domain/yearMonth'
import { isNextMonth, latestMonth } from '../domain/monthSelection'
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

/**
 * Creates the month after the latest one as a copy and returns it, for the "+ Ny månad" button.
 * The list is refetched first so the target is the server's current latest + 1; AlreadyExists
 * (someone else was faster) counts as success. With no months at all nothing is created and the
 * current calendar month is returned: its page offers the plain create flow.
 */
export function useCreateLatestNextMonth(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()

  return useMutation({
    meta: { silent: true },
    mutationFn: async (): Promise<YearMonth> => {
      const months = await queryClient.fetchQuery({
        queryKey: monthKeys.list(householdId),
        staleTime: 0,
        queryFn: () => fetchMonths(api, householdId),
      })
      const latest = latestMonth(months)
      if (latest === null) return currentYearMonth()
      const target = addMonths(latest, 1)
      try {
        unwrap(
          await api.POST('/api/households/{householdId}/months/next', {
            params: { path: { householdId } },
          }),
        )
      } catch (e) {
        // Created by someone else in the meantime: it exists now, which is what we wanted.
        if (!(e instanceof ApiError && e.errorCode === 'Month.AlreadyExists')) throw e
      }
      return target
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) }),
  })
}
