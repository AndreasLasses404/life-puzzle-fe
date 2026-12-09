import type { QueryClient } from '@tanstack/react-query'
import type { HouseholdHubConnection } from '@/shared/realtime/householdHub'
import type { PantryItemResponse } from '@/shared/api/types'
import {
  hasPendingPantryMutation,
  invalidateNeedsAttention,
  updatePantryList,
} from '../api/pantryListCache'
import { removePantryItem, upsertPantryItem } from '../domain/pantryCache'

/** Applies the household's pantry events to the query cache. */
export function registerPantryEventHandlers(
  connection: HouseholdHubConnection,
  queryClient: QueryClient,
  householdId: string,
) {
  const isPending = (itemId: string) => hasPendingPantryMutation(queryClient, householdId, itemId)

  const onItem = (item: PantryItemResponse) => {
    if (item.householdId !== householdId) return
    // The needs-attention list is computed by the server: look again whatever the event was.
    void invalidateNeedsAttention(queryClient, householdId)
    if (isPending(item.id)) return
    updatePantryList(queryClient, householdId, (items) => upsertPantryItem(items, item))
  }
  connection.on('PantryItemCreated', onItem)
  connection.on('PantryItemUpdated', onItem)
  connection.on('PantryItemDeleted', ({ householdId: from, pantryItemId }) => {
    if (from !== householdId) return
    void invalidateNeedsAttention(queryClient, householdId)
    if (isPending(pantryItemId)) return
    updatePantryList(queryClient, householdId, (items) => removePantryItem(items, pantryItemId))
  })
}
