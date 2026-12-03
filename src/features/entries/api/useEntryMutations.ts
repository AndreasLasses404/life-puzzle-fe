import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { monthKeys } from '@/features/months/api/monthKeys'
import type { EntryKind } from '../entryKind'

export interface EntryInput {
  kind: EntryKind
  memberId: string
  description: string
  amount: number
}

function useEntryMutationOptions(householdId: string, monthId: string) {
  const queryClient = useQueryClient()
  return {
    meta: { silent: true },
    // Not returned: the mutation (and the sheet's onSuccess) must not wait for the refetch.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: monthKeys.detail(householdId, monthId) })
    },
    onError: (error: unknown) => {
      // The entry or month is gone: refresh the list (a prefix of the detail key) too.
      if (error instanceof ApiError && error.status === 404) {
        void queryClient.invalidateQueries({ queryKey: monthKeys.list(householdId) })
      }
    },
  }
}

export function useCreateEntry(householdId: string, monthId: string) {
  const api = useApi()
  return useMutation({
    ...useEntryMutationOptions(householdId, monthId),
    mutationFn: async ({ kind, ...body }: EntryInput) => {
      const path = { householdId, monthId }
      return unwrap(
        kind === 'expense'
          ? await api.POST('/api/households/{householdId}/months/{monthId}/expenses', {
              params: { path },
              body,
            })
          : await api.POST('/api/households/{householdId}/months/{monthId}/incomes', {
              params: { path },
              body,
            }),
      )
    },
  })
}

export function useUpdateEntry(householdId: string, monthId: string) {
  const api = useApi()
  return useMutation({
    ...useEntryMutationOptions(householdId, monthId),
    mutationFn: async ({ kind, entryId, ...body }: EntryInput & { entryId: string }) => {
      const path = { householdId, monthId, entryId }
      return unwrap(
        kind === 'expense'
          ? await api.PUT('/api/households/{householdId}/months/{monthId}/expenses/{entryId}', {
              params: { path },
              body,
            })
          : await api.PUT('/api/households/{householdId}/months/{monthId}/incomes/{entryId}', {
              params: { path },
              body,
            }),
      )
    },
  })
}

export function useDeleteEntry(householdId: string, monthId: string) {
  const api = useApi()
  return useMutation({
    ...useEntryMutationOptions(householdId, monthId),
    mutationFn: async ({ kind, entryId }: { kind: EntryKind; entryId: string }) => {
      const path = { householdId, monthId, entryId }
      return unwrap(
        kind === 'expense'
          ? await api.DELETE('/api/households/{householdId}/months/{monthId}/expenses/{entryId}', {
              params: { path },
            })
          : await api.DELETE('/api/households/{householdId}/months/{monthId}/incomes/{entryId}', {
              params: { path },
            }),
      )
    },
  })
}
