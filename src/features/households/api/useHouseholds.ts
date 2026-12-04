import { useQuery } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { HouseholdResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { householdKeys } from './householdKeys'

export function useHouseholds() {
  const api = useApi()
  return useQuery({
    queryKey: householdKeys.list(),
    queryFn: async (): Promise<HouseholdResponse[]> =>
      unwrap(await api.GET('/api/households', { params: { query: { page: 1, pageSize: 100 } } }))
        .items,
  })
}

export function useHousehold(householdId: string) {
  const api = useApi()
  return useQuery({
    queryKey: householdKeys.detail(householdId),
    queryFn: async () =>
      unwrap(await api.GET('/api/households/{householdId}', { params: { path: { householdId } } })),
  })
}
