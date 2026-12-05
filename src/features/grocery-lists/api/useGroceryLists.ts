import { useQuery } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { GroceryListDetailResponse, GroceryListResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { groceryListKeys } from './groceryListKeys'

/** The household's lists, newest first (first page of 100, the API maximum). */
export function useGroceryLists(householdId: string) {
  const api = useApi()
  return useQuery({
    queryKey: groceryListKeys.lists(householdId),
    queryFn: async (): Promise<GroceryListResponse[]> =>
      unwrap(
        await api.GET('/api/households/{householdId}/grocery-lists', {
          params: { path: { householdId }, query: { page: 1, pageSize: 100 } },
        }),
      ).items,
  })
}

/** One list with all its items, oldest item first. */
export function useGroceryList(
  householdId: string,
  listId: string,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const api = useApi()
  return useQuery({
    enabled,
    queryKey: groceryListKeys.detail(householdId, listId),
    queryFn: async (): Promise<GroceryListDetailResponse> =>
      unwrap(
        await api.GET('/api/households/{householdId}/grocery-lists/{groceryListId}', {
          params: { path: { householdId, groceryListId: listId } },
        }),
      ),
  })
}
