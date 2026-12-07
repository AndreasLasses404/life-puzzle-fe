import type { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/shared/api/apiError'
import { monthKeys } from './monthKeys'

export const MONTH_SETTLED_CODE = 'Month.Settled'

/**
 * A month-scoped mutation failed because the month is gone (404) or has been settled by someone
 * else (409 Month.Settled): refresh the list (prefix of the detail key) so the UI catches up.
 */
export function invalidateMonthsOn404(
  queryClient: QueryClient,
  householdId: string,
  error: unknown,
): void {
  if (
    error instanceof ApiError &&
    (error.status === 404 || error.errorCode === MONTH_SETTLED_CODE)
  ) {
    void queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) })
  }
}
