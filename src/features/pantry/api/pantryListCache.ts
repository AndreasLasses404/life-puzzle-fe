import type { QueryClient } from '@tanstack/react-query'
import type { PantryItemResponse } from '@/shared/api/types'
import { pantryKeys } from './pantryKeys'

type Items = PantryItemResponse[] | undefined

/**
 * Applies a change to the cached pantry list. A fetch already in flight may have been read before
 * this change and would overwrite it (or, on first load, the change had no data to apply to):
 * restart it, the new response includes the change. Cancel first: a refetch alone reuses an
 * in-flight first load instead of restarting it.
 */
export function updatePantryList(
  queryClient: QueryClient,
  householdId: string,
  fn: (items: Items) => Items,
) {
  const queryKey = pantryKeys.list(householdId)
  queryClient.setQueryData<PantryItemResponse[]>(queryKey, fn)
  if (queryClient.isFetching({ queryKey }) > 0) {
    void queryClient
      .cancelQueries({ queryKey })
      .then(() => queryClient.refetchQueries({ queryKey, type: 'active' }))
  }
}

/** True while a change to the item made on this device is still being saved. */
export function hasPendingPantryMutation(
  queryClient: QueryClient,
  householdId: string,
  itemId: string,
): boolean {
  return pantryItemMutations(queryClient, householdId, 'pending').some(
    (m) => (m.state.variables as { itemId?: string } | undefined)?.itemId === itemId,
  )
}

export function pantryItemMutations(
  queryClient: QueryClient,
  householdId: string,
  status?: 'pending',
) {
  return queryClient
    .getMutationCache()
    .findAll({ mutationKey: pantryKeys.itemMutations(householdId), status })
}

/** The needs-attention query follows the server (expiry and thresholds are computed there). */
export function invalidateNeedsAttention(queryClient: QueryClient, householdId: string) {
  return queryClient.invalidateQueries({ queryKey: pantryKeys.needsAttention(householdId) })
}
