import type { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/shared/api/apiError'
import { monthKeys } from './monthKeys'

/** A 404 on a month-scoped mutation means the month is gone: refresh the list (prefix of the detail key). */
export function invalidateMonthsOn404(
  queryClient: QueryClient,
  householdId: string,
  error: unknown,
): void {
  if (error instanceof ApiError && error.status === 404) {
    void queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) })
  }
}
