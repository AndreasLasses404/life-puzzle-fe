import { useQuery } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { MemberResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { memberKeys } from './memberKeys'

export function useMembers(householdId: string) {
  const api = useApi()
  return useQuery({
    queryKey: memberKeys.list(householdId),
    queryFn: async (): Promise<MemberResponse[]> =>
      unwrap(
        await api.GET('/api/households/{householdId}/members', {
          params: { path: { householdId }, query: { page: 1, pageSize: 100 } },
        }),
      ).items,
  })
}
