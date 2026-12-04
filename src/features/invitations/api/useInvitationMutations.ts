import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { householdKeys } from '@/features/households/api/householdKeys'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'

export interface CreateInvitationInput {
  email: string
  memberId?: string
}

export function useCreateInvitation(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async (body: CreateInvitationInput) =>
      unwrap(
        await api.POST('/api/households/{householdId}/invitations', {
          params: { path: { householdId } },
          body,
        }),
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: householdKeys.invitations(householdId) }),
  })
}

export function useRevokeInvitation(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (invitationId: string) =>
      unwrap(
        await api.DELETE('/api/households/{householdId}/invitations/{invitationId}', {
          params: { path: { householdId, invitationId } },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: householdKeys.invitations(householdId) })
      toast.success('Inbjudan återkallades')
    },
  })
}
