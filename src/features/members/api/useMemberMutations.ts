import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { groceryListKeys } from '@/features/grocery-lists/api/groceryListKeys'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import type { MemberKind } from '../memberKind'
import { memberKeys } from './memberKeys'

export interface MemberInput {
  name: string
  kind: MemberKind
}

export function useCreateMember(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ name, kind }: MemberInput) =>
      unwrap(
        await api.POST('/api/households/{householdId}/members', {
          params: { path: { householdId } },
          body: { name, kind },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: memberKeys.list(householdId) }),
  })
}

/** Always sends `kind`: it is unconfirmed whether omitting it keeps the stored value. */
export function useUpdateMember(householdId: string, memberId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ name, kind }: MemberInput) =>
      unwrap(
        await api.PUT('/api/households/{householdId}/members/{memberId}', {
          params: { path: { householdId, memberId } },
          body: { name, kind },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: memberKeys.list(householdId) }),
  })
}

export function useDeleteMember(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (memberId: string) =>
      unwrap(
        await api.DELETE('/api/households/{householdId}/members/{memberId}', {
          params: { path: { householdId, memberId } },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: memberKeys.list(householdId) })
      // Deleting a member clears their shopper without a realtime event.
      void queryClient.invalidateQueries({ queryKey: groceryListKeys.all(householdId) })
      toast.success('Medlemmen togs bort')
    },
  })
}

export function useUnlinkMember(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (memberId: string) =>
      unwrap(
        await api.DELETE('/api/households/{householdId}/members/{memberId}/user-link', {
          params: { path: { householdId, memberId } },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: memberKeys.list(householdId) })
      toast.success('Kontot kopplades bort')
    },
  })
}
