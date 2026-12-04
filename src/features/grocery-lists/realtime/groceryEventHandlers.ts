import type { QueryClient } from '@tanstack/react-query'
import type { GroceryListDetailResponse, GroceryListResponse } from '@/shared/api/types'
import { groceryListKeys } from '../api/groceryListKeys'
import { hasPendingItemMutation } from '../api/useGroceryItemMutations'
import {
  applyListToDetail,
  removeItem,
  removeList,
  upsertItem,
  upsertList,
} from '../domain/groceryCache'
import type { GroceryHubConnection } from './groceryHub'

type Lists = GroceryListResponse[] | undefined
type Detail = GroceryListDetailResponse | undefined

/** Applies the household's grocery events to the query cache. */
export function registerGroceryEventHandlers(
  connection: GroceryHubConnection,
  queryClient: QueryClient,
  householdId: string,
) {
  const listsKey = groceryListKeys.lists(householdId)
  const detailKey = (listId: string) => groceryListKeys.detail(householdId, listId)
  const updateDetail = (listId: string, fn: (d: Detail) => Detail) =>
    queryClient.setQueryData<GroceryListDetailResponse>(detailKey(listId), fn)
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

  const onItem = (item: Parameters<typeof upsertItem>[1]) => {
    if (isPending(item.groceryListId, item.id)) return
    updateDetail(item.groceryListId, (d) => upsertItem(d, item))
  }
  connection.on('GroceryItemCreated', onItem)
  connection.on('GroceryItemUpdated', onItem)
  connection.on('GroceryItemDeleted', ({ householdId: from, groceryListId, groceryItemId }) => {
    if (from !== householdId || isPending(groceryListId, groceryItemId)) return
    updateDetail(groceryListId, (d) => removeItem(d, groceryItemId))
  })
}
