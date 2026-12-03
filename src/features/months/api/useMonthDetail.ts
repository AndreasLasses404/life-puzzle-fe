import { useQuery } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { MonthDetailResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { monthKeys } from './monthKeys'

/** One month with its entries; disabled while `monthId` is undefined. */
export function useMonthDetail(householdId: string, monthId: string | undefined) {
  const api = useApi()
  return useQuery({
    queryKey: monthKeys.detail(householdId, monthId ?? ''),
    enabled: monthId !== undefined,
    queryFn: async (): Promise<MonthDetailResponse> =>
      unwrap(
        await api.GET('/api/households/{householdId}/months/{monthId}', {
          params: { path: { householdId, monthId: monthId ?? '' } },
        }),
      ),
  })
}
