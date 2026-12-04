import { useMutation, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { GroceryListDetailResponse, GroceryListResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { applyListToDetail, removeList, upsertList } from '../domain/groceryCache'
import { clearLastGroceryListId } from '../lastGroceryList'
import { groceryListKeys } from './groceryListKeys'

type Lists = GroceryListResponse[] | undefined

export function useCreateGroceryList(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async (name: string) =>
      unwrap(
        await api.POST('/api/households/{householdId}/grocery-lists', {
          params: { path: { householdId } },
          body: { name },
        }),
      ),
    onSuccess: (list) => {
      queryClient.setQueryData<Lists>(groceryListKeys.lists(householdId), (lists) =>
        upsertList(lists, list),
      )
    },
  })
}

export function useRenameGroceryList(householdId: string, listId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async (name: string) =>
      unwrap(
        await api.PUT('/api/households/{householdId}/grocery-lists/{groceryListId}', {
          params: { path: { householdId, groceryListId: listId } },
          body: { name },
        }),
      ),
    onSuccess: (list) => {
      queryClient.setQueryData<Lists>(groceryListKeys.lists(householdId), (lists) =>
        upsertList(lists, list),
      )
      queryClient.setQueryData<GroceryListDetailResponse>(
        groceryListKeys.detail(householdId, listId),
        (detail) => applyListToDetail(detail, list),
      )
    },
  })
}

/** The caller navigates away first, then removes the detail query (see GroceryListMenu). */
export function useDeleteGroceryList(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (listId: string) => {
      unwrap(
        await api.DELETE('/api/households/{householdId}/grocery-lists/{groceryListId}', {
          params: { path: { householdId, groceryListId: listId } },
        }),
      )
    },
    onSuccess: (_data, listId) => {
      queryClient.setQueryData<Lists>(groceryListKeys.lists(householdId), (lists) =>
        removeList(lists, listId),
      )
      clearLastGroceryListId(householdId, listId)
    },
  })
}
