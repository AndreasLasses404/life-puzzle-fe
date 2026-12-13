import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, unwrap } from '@/shared/api/apiError'
import type { GroceryListDetailResponse, GroceryListResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { applyListToDetail, removeList, upsertList } from '../domain/groceryCache'
import { groceryListKeys } from './groceryListKeys'

type Lists = GroceryListResponse[] | undefined

export interface CreateGroceryListInput {
  name: string
  /** Copies this list's items and categories (unticked) into the new list. */
  copyFromListId?: string
}

/** Takes a name, or a name with the list to copy from. */
export function useCreateGroceryList(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async (input: string | CreateGroceryListInput) => {
      const { name, copyFromListId } = typeof input === 'string' ? { name: input } : input
      return unwrap(
        await api.POST('/api/households/{householdId}/grocery-lists', {
          params: { path: { householdId } },
          body: copyFromListId ? { name, copyFromListId } : { name },
        }),
      )
    },
    onSuccess: (list) => {
      queryClient.setQueryData<Lists>(groceryListKeys.lists(householdId), (lists) =>
        upsertList(lists, list),
      )
    },
  })
}

/**
 * Adds the household's low-stock pantry items to the list. The lists and the list detail are
 * refetched, since the import changes both.
 */
export function useImportLowStockItems(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    meta: { silent: true },
    mutationFn: async (listId: string) =>
      unwrap(
        await api.POST(
          '/api/households/{householdId}/grocery-lists/{groceryListId}/low-stock-imports',
          { params: { path: { householdId, groceryListId: listId } } },
        ),
      ),
    onSuccess: (_result, listId) => {
      void queryClient.invalidateQueries({ queryKey: groceryListKeys.lists(householdId) })
      void queryClient.invalidateQueries({ queryKey: groceryListKeys.detail(householdId, listId) })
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

/** Sets (a member id) or clears (null) who is shopping for the list. Optimistic. */
export function useSetGroceryListShopper(householdId: string, listId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  const listsKey = groceryListKeys.lists(householdId)
  const detailKey = groceryListKeys.detail(householdId, listId)

  const setShopper = (shopperMemberId: string | null) => {
    queryClient.setQueryData<Lists>(listsKey, (lists) =>
      lists?.map((l) => (l.id === listId ? { ...l, shopperMemberId } : l)),
    )
    queryClient.setQueryData<GroceryListDetailResponse>(detailKey, (detail) =>
      detail ? { ...detail, shopperMemberId } : detail,
    )
  }

  return useMutation({
    meta: { silent: true },
    mutationFn: async (memberId: string | null) =>
      unwrap(
        await api.PUT('/api/households/{householdId}/grocery-lists/{groceryListId}/shopper', {
          params: { path: { householdId, groceryListId: listId } },
          body: { memberId },
        }),
      ),
    onMutate: async (memberId) => {
      await queryClient.cancelQueries({ queryKey: listsKey })
      await queryClient.cancelQueries({ queryKey: detailKey })
      const previous =
        queryClient.getQueryData<GroceryListDetailResponse>(detailKey)?.shopperMemberId ??
        queryClient.getQueryData<Lists>(listsKey)?.find((l) => l.id === listId)?.shopperMemberId ??
        null
      setShopper(memberId)
      return { previous }
    },
    onSuccess: (list) => {
      queryClient.setQueryData<Lists>(listsKey, (lists) => upsertList(lists, list))
      queryClient.setQueryData<GroceryListDetailResponse>(detailKey, (detail) =>
        applyListToDetail(detail, list),
      )
    },
    onError: (error, _memberId, context) => {
      if (error instanceof ApiError && error.status === 404) {
        void queryClient.invalidateQueries({ queryKey: listsKey })
        void queryClient.invalidateQueries({ queryKey: detailKey })
      } else if (context) {
        setShopper(context.previous)
      }
      toast.error('Kunde inte ändra vem som handlar.')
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
    },
  })
}

/** Marks the list done; the response replaces the cached list so it turns read-only at once. */
export function useCompleteGroceryList(householdId: string, listId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PUT('/api/households/{householdId}/grocery-lists/{groceryListId}/status', {
          params: { path: { householdId, groceryListId: listId } },
          body: { status: 'Done' },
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
