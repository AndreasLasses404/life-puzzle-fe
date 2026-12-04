import { useQuery } from '@tanstack/react-query'
import { householdKeys } from '@/features/households/api/householdKeys'
import { unwrap } from '@/shared/api/apiError'
import type { InvitationResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'

/** Only owners may list invitations (members get 403), so callers pass `enabled: isOwner`. */
export function useInvitations(householdId: string, { enabled }: { enabled: boolean }) {
  const api = useApi()
  return useQuery({
    queryKey: householdKeys.invitations(householdId),
    enabled,
    queryFn: async (): Promise<InvitationResponse[]> =>
      unwrap(
        await api.GET('/api/households/{householdId}/invitations', {
          params: { path: { householdId }, query: { page: 1, pageSize: 100 } },
        }),
      ).items,
  })
}
