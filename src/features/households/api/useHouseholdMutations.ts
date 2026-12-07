import { useMutation, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { HouseholdResponse } from '@/shared/api/types'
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

/** Changes the household's currency; the name is required by the PUT, so it is sent unchanged. */
export function useChangeHouseholdCurrency(householdId: string, name: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async (currency: string) =>
      unwrap(
        await api.PUT('/api/households/{householdId}', {
          params: { path: { householdId } },
          body: { name, currency },
        }),
      ),
    // Every amount in the app is formatted in the household's currency.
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
      // Remove it from the list now so HomeRedirect cannot route back to it before the refetch lands.
      queryClient.setQueryData<HouseholdResponse[]>(householdKeys.list(), (old) =>
        old?.filter((h) => h.id !== householdId),
      )
      void queryClient.invalidateQueries({ queryKey: householdKeys.all })
    },
  })
}
