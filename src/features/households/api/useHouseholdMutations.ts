import { useMutation, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import { useApi } from '@/shared/api/useApi'
import { clearLastHouseholdId } from '../lastHousehold'
import { householdKeys } from './householdKeys'

export function useRenameHousehold(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async (name: string) =>
      unwrap(
        await api.PUT('/api/households/{householdId}', {
          params: { path: { householdId } },
          body: { name },
        }),
      ),
    // Header (detail) and switcher (list) show the name.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: householdKeys.detail(householdId) }),
        queryClient.invalidateQueries({ queryKey: householdKeys.list() }),
      ]),
  })
}

export function useDeleteHousehold(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async () =>
      unwrap(
        await api.DELETE('/api/households/{householdId}', { params: { path: { householdId } } }),
      ),
    onSuccess: () => {
      clearLastHouseholdId(householdId)
      // Drop the detail so it is not refetched (it would 404); the rest refetches.
      queryClient.removeQueries({ queryKey: householdKeys.detail(householdId) })
      void queryClient.invalidateQueries({ queryKey: householdKeys.all })
    },
  })
}
