import { useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { useAuth } from '@/shared/auth/useAuth'
import { householdKeys } from '@/features/households/api/householdKeys'

/**
 * Accepts every pending invitation once per signed-in user (cached by uid, never refetched),
 * sequentially. Failures are logged and never block the caller.
 */
export function useAcceptPendingInvitations(): { done: boolean } {
  const api = useApi()
  const queryClient = useQueryClient()
  const uid = useAuth().user?.uid

  const { isSuccess } = useQuery({
    queryKey: ['accept-pending-invitations', uid],
    enabled: uid !== undefined,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    queryFn: async () => {
      try {
        const { items } = unwrap(
          await api.GET('/api/me/invitations', { params: { query: { page: 1, pageSize: 100 } } }),
        )
        for (const { id } of items) {
          try {
            unwrap(
              await api.POST('/api/me/invitations/{invitationId}/acceptance', {
                params: { path: { invitationId: id } },
              }),
            )
          } catch (e) {
            console.warn('Could not accept invitation', id, e)
          }
        }
      } catch (e) {
        console.warn('Could not load pending invitations', e)
      }
      await queryClient.invalidateQueries({ queryKey: householdKeys.all })
      return true
    },
  })

  return { done: isSuccess }
}
