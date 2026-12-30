import { useQuery } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { MonthListItemResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { monthKeys } from './monthKeys'

type Api = ReturnType<typeof useApi>

export async function fetchMonths(api: Api, householdId: string): Promise<MonthListItemResponse[]> {
  return unwrap(
    await api.GET('/api/households/{householdId}/months', {
      params: { path: { householdId }, query: { page: 1, pageSize: 100 } },
    }),
  ).items
}

export function useMonths(householdId: string) {
  const api = useApi()
  return useQuery({
    queryKey: monthKeys.list(householdId),
    queryFn: () => fetchMonths(api, householdId),
  })
}
