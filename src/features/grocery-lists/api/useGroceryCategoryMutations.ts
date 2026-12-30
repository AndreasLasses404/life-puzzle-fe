import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { unwrap } from '@/shared/api/apiError'
import type { GroceryListDetailResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import {
  applyCategoryOrder,
  removeCategory,
  renameCategory,
  replaceCategories,
  upsertCategory,
} from '../domain/groceryCache'
import { groceryListKeys } from './groceryListKeys'

/**
 * Category changes of one list. On failure a toast is shown and the list is refetched, so what is
 * shown ends up matching the server (a name someone else just took, a category that got an item).
 */
function useCategoryCache(householdId: string, listId: string) {
  const queryClient = useQueryClient()
  const queryKey = groceryListKeys.detail(householdId, listId)
  return {
    queryKey,
    queryClient,
    update: (
      fn: (d: GroceryListDetailResponse | undefined) => GroceryListDetailResponse | undefined,
    ) => queryClient.setQueryData<GroceryListDetailResponse>(queryKey, fn),
    resync: (message: string) => {
      toast.error(message)
      void queryClient.invalidateQueries({ queryKey })
    },
  }
}

/** Adds a category (a trimmed name not yet on the list) at the end of the list's order. */
export function useAddGroceryCategory(householdId: string, listId: string) {
  const api = useApi()
  const cache = useCategoryCache(householdId, listId)
  return useMutation({
    meta: { silent: true },
    mutationFn: async (name: string) =>
      unwrap(
        await api.POST('/api/households/{householdId}/grocery-lists/{groceryListId}/categories', {
          params: { path: { householdId, groceryListId: listId } },
          body: { name },
        }),
      ),
    onSuccess: (category) => cache.update((d) => upsertCategory(d, category)),
    onError: () => cache.resync('Kunde inte lägga till kategorin.'),
  })
}

/**
 * Renames a category. Nothing shows before the server accepts it (the sheet that asks for the
 * name shows a refusal, such as a name already on the list); then the category and its items
 * take the new name.
 */
export function useRenameGroceryCategory(householdId: string, listId: string) {
  const api = useApi()
  const cache = useCategoryCache(householdId, listId)
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ categoryId, name }: { categoryId: string; name: string }) =>
      unwrap(
        await api.PUT(
          '/api/households/{householdId}/grocery-lists/{groceryListId}/categories/{categoryId}',
          {
            params: { path: { householdId, groceryListId: listId, categoryId } },
            body: { name },
          },
        ),
      ),
    onSuccess: (category) => cache.update((d) => renameCategory(d, category)),
  })
}

/** Removes an empty category. It disappears at once and comes back if the server refuses. */
export function useRemoveGroceryCategory(householdId: string, listId: string) {
  const api = useApi()
  const cache = useCategoryCache(householdId, listId)
  return useMutation({
    meta: { silent: true },
    mutationFn: async (categoryId: string) => {
      unwrap(
        await api.DELETE(
          '/api/households/{householdId}/grocery-lists/{groceryListId}/categories/{categoryId}',
          { params: { path: { householdId, groceryListId: listId, categoryId } } },
        ),
      )
    },
    onMutate: async (categoryId) => {
      await cache.queryClient.cancelQueries({ queryKey: cache.queryKey })
      cache.update((d) => removeCategory(d, listId, categoryId))
    },
    onError: () => cache.resync('Kunde inte ta bort kategorin.'),
  })
}

/**
 * Stores a new order of the list's categories (all of their ids, in the new order). The order
 * shows at once; the server's answer then replaces it, and a failure puts the old one back.
 */
export function useReorderGroceryCategories(householdId: string, listId: string) {
  const api = useApi()
  const cache = useCategoryCache(householdId, listId)
  return useMutation({
    meta: { silent: true },
    mutationFn: async (categoryIds: string[]) =>
      unwrap(
        await api.PUT(
          '/api/households/{householdId}/grocery-lists/{groceryListId}/categories/order',
          {
            params: { path: { householdId, groceryListId: listId } },
            body: { categoryIds },
          },
        ),
      ),
    onMutate: async (categoryIds) => {
      await cache.queryClient.cancelQueries({ queryKey: cache.queryKey })
      cache.update((d) => applyCategoryOrder(d, listId, categoryIds))
    },
    onSuccess: (categories) => cache.update((d) => replaceCategories(d, listId, categories)),
    onError: () => cache.resync('Kunde inte flytta kategorin.'),
  })
}
