import type { QueryClient } from '@tanstack/react-query'
import type { GroceryListDetailResponse, GroceryListResponse } from '@/shared/api/types'
import { groceryListKeys } from '../api/groceryListKeys'
import { hasPendingItemMutation } from '../api/useGroceryItemMutations'
import {
  applyListToDetail,
  removeCategory,
  removeItem,
  removeList,
  renameCategory,
  replaceCategories,
  upsertCategory,
  upsertItem,
  upsertList,
} from '../domain/groceryCache'
import type { HouseholdHubConnection } from '@/shared/realtime/householdHub'

type Lists = GroceryListResponse[] | undefined
type Detail = GroceryListDetailResponse | undefined

/** Applies the household's grocery events to the query cache. */
export function registerGroceryEventHandlers(
  connection: HouseholdHubConnection,
  queryClient: QueryClient,
  householdId: string,
) {
  const listsKey = groceryListKeys.lists(householdId)
  const detailKey = (listId: string) => groceryListKeys.detail(householdId, listId)
  const updateDetail = (listId: string, fn: (d: Detail) => Detail) => {
    queryClient.setQueryData<GroceryListDetailResponse>(detailKey(listId), fn)
    // A fetch already in flight may have been read before this change and would overwrite it (or,
    // on first load, the change had no data to apply to): restart it, the new response includes it.
    // Cancel first: a refetch alone reuses an in-flight first load instead of restarting it.
    const queryKey = detailKey(listId)
    if (queryClient.isFetching({ queryKey }) > 0) {
      void queryClient
        .cancelQueries({ queryKey })
        .then(() => queryClient.refetchQueries({ queryKey, type: 'active' }))
    }
  }
  const isPending = (listId: string, itemId: string) =>
    hasPendingItemMutation(queryClient, householdId, listId, itemId)

  const onList = (list: GroceryListResponse) => {
    if (list.householdId !== householdId) return
    queryClient.setQueryData<Lists>(listsKey, (lists) => upsertList(lists, list))
    updateDetail(list.id, (d) => applyListToDetail(d, list))
  }
  connection.on('GroceryListCreated', onList)
  connection.on('GroceryListUpdated', onList)
  connection.on('GroceryListDeleted', ({ householdId: from, groceryListId }) => {
    if (from !== householdId) return
    queryClient.setQueryData<Lists>(listsKey, (lists) => removeList(lists, groceryListId))
    // A page showing the list refetches, gets 404 and moves on.
    void queryClient.invalidateQueries({ queryKey: detailKey(groceryListId) })
  })

  // The overview shows item counts per list: refetch them whenever an item changes.
  const refreshCounts = () => void queryClient.invalidateQueries({ queryKey: listsKey })

  const onItem = (item: Parameters<typeof upsertItem>[1]) => {
    refreshCounts()
    if (isPending(item.groceryListId, item.id)) return
    updateDetail(item.groceryListId, (d) => upsertItem(d, item))
  }
  connection.on('GroceryItemCreated', onItem)
  connection.on('GroceryItemUpdated', onItem)
  // Every item of the changed groups in its new order. A move does not necessarily bump
  // updatedAtUtc, so the items are forced in, except those with a change of our own in flight.
  connection.on('GroceryItemsReordered', ({ householdId: from, groceryListId, items }) => {
    if (from !== householdId) return
    const changed = items.filter((item) => !isPending(groceryListId, item.id))
    if (changed.length === 0) return
    updateDetail(groceryListId, (d) =>
      changed.reduce((detail, item) => upsertItem(detail, item, { force: true }), d),
    )
  })
  connection.on('GroceryItemDeleted', ({ householdId: from, groceryListId, groceryItemId }) => {
    if (from !== householdId) return
    refreshCounts()
    if (isPending(groceryListId, groceryItemId)) return
    updateDetail(groceryListId, (d) => removeItem(d, groceryItemId))
  })

  // A category event carries no household id when it is the category itself; the detail key has it.
  connection.on('GroceryCategoryCreated', (category) =>
    updateDetail(category.groceryListId, (d) => upsertCategory(d, category)),
  )
  connection.on('GroceryCategoryUpdated', (category) =>
    updateDetail(category.groceryListId, (d) => renameCategory(d, category)),
  )
  connection.on('GroceryCategoryDeleted', ({ householdId: from, groceryListId, id }) => {
    if (from !== householdId) return
    updateDetail(groceryListId, (d) => removeCategory(d, groceryListId, id))
  })
  connection.on(
    'GroceryCategoriesReordered',
    ({ householdId: from, groceryListId, categories }) => {
      if (from !== householdId) return
      updateDetail(groceryListId, (d) => replaceCategories(d, groceryListId, categories))
    },
  )
}
