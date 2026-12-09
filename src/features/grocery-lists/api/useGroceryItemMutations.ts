import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, unwrap } from '@/shared/api/apiError'
import type { GroceryItemResponse, GroceryListDetailResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { removeItem, upsertItem } from '../domain/groceryCache'
import { groceryListKeys } from './groceryListKeys'

type Detail = GroceryListDetailResponse | undefined

export interface CreateItemBody {
  name: string
  quantity: string | null
  category: string | null
}
/**
 * PUT replaces the item: a field left out is cleared. Category and the pantry link are therefore
 * required, so every call site has to pass the item's current values on.
 */
export interface ItemBody extends CreateItemBody {
  pantryItemId: string | null
  pantryQuantity: number | null
}
export interface UpdateItemVariables extends ItemBody {
  itemId: string
  isChecked: boolean
}

function itemMutations(
  queryClient: QueryClient,
  householdId: string,
  listId: string,
  itemId: string,
  status?: 'pending',
) {
  return queryClient
    .getMutationCache()
    .findAll({ mutationKey: groceryListKeys.itemMutations(householdId, listId), status })
    .filter((m) => {
      const v = m.state.variables as { itemId?: string; itemIds?: string[] } | undefined
      return v?.itemId === itemId || (v?.itemIds?.includes(itemId) ?? false)
    })
}

/** True while a change to the item made on this device is still being saved. */
export function hasPendingItemMutation(
  queryClient: QueryClient,
  householdId: string,
  listId: string,
  itemId: string,
): boolean {
  return itemMutations(queryClient, householdId, listId, itemId, 'pending').length > 0
}

/** Shared cache plumbing of the optimistic item mutations. */
function useItemCache(householdId: string, listId: string) {
  const queryClient = useQueryClient()
  const key = groceryListKeys.detail(householdId, listId)
  const update = (fn: (detail: Detail) => Detail) =>
    queryClient.setQueryData<GroceryListDetailResponse>(key, fn)
  return {
    queryClient,
    mutationKey: groceryListKeys.itemMutations(householdId, listId),
    update,
    async begin(itemIds: string[]): Promise<GroceryItemResponse[]> {
      await queryClient.cancelQueries({ queryKey: key })
      const items = queryClient.getQueryData<GroceryListDetailResponse>(key)?.items ?? []
      return items.filter((i) => itemIds.includes(i.id))
    },
    /**
     * Id of the newest change to the item. Taken in onMutate it is the running mutation's own id;
     * on settle, a different value means a later change owns the item's final state, whatever
     * order the responses arrive in.
     */
    latestChange: (itemId: string) =>
      Math.max(
        0,
        ...itemMutations(queryClient, householdId, listId, itemId).map((m) => m.mutationId),
      ),
    restore(previous: GroceryItemResponse[], error: unknown) {
      if (error instanceof ApiError && error.status === 404) {
        void queryClient.invalidateQueries({ queryKey: key })
        return
      }
      for (const item of previous) update((d) => upsertItem(d, item, { force: true }))
    },
  }
}

export function useAddGroceryItem(householdId: string, listId: string) {
  const api = useApi()
  const { update } = useItemCache(householdId, listId)
  return useMutation({
    meta: { silent: true },
    mutationFn: async (body: CreateItemBody) =>
      unwrap(
        await api.POST('/api/households/{householdId}/grocery-lists/{groceryListId}/items', {
          params: { path: { householdId, groceryListId: listId } },
          body,
        }),
      ),
    onSuccess: (item) => update((d) => upsertItem(d, item)),
  })
}

export function useUpdateGroceryItem(householdId: string, listId: string) {
  const api = useApi()
  const cache = useItemCache(householdId, listId)
  return useMutation({
    mutationKey: cache.mutationKey,
    mutationFn: async ({ itemId, ...body }: UpdateItemVariables) =>
      unwrap(
        await api.PUT(
          '/api/households/{householdId}/grocery-lists/{groceryListId}/items/{groceryItemId}',
          { params: { path: { householdId, groceryListId: listId, groceryItemId: itemId } }, body },
        ),
      ),
    onMutate: async ({ itemId, ...body }) => {
      const change = cache.latestChange(itemId)
      const previous = await cache.begin([itemId])
      for (const item of previous)
        cache.update((d) => upsertItem(d, { ...item, ...body }, { force: true }))
      return { previous, change }
    },
    onSuccess: (item, { itemId }, context) => {
      if (cache.latestChange(itemId) === context.change)
        cache.update((d) => upsertItem(d, item, { force: true }))
    },
    onError: (error, { itemId }, context) => {
      if (context && cache.latestChange(itemId) === context.change)
        cache.restore(context.previous, error)
    },
  })
}

export function useDeleteGroceryItem(householdId: string, listId: string) {
  const api = useApi()
  const cache = useItemCache(householdId, listId)
  return useMutation({
    mutationKey: cache.mutationKey,
    mutationFn: async ({ itemId }: { itemId: string }) => {
      unwrap(
        await api.DELETE(
          '/api/households/{householdId}/grocery-lists/{groceryListId}/items/{groceryItemId}',
          { params: { path: { householdId, groceryListId: listId, groceryItemId: itemId } } },
        ),
      )
    },
    onMutate: async ({ itemId }) => {
      const previous = await cache.begin([itemId])
      cache.update((d) => removeItem(d, itemId))
      return { previous }
    },
    onError: (error, _variables, context) => cache.restore(context?.previous ?? [], error),
  })
}

class ClearCheckedError extends Error {
  constructor(readonly failedIds: string[]) {
    super('Some items could not be deleted')
  }
}

/** Deletes the given (ticked) items, one request each; restores the ones that fail. */
export function useClearCheckedItems(householdId: string, listId: string) {
  const api = useApi()
  const cache = useItemCache(householdId, listId)
  return useMutation({
    mutationKey: cache.mutationKey,
    meta: { silent: true },
    mutationFn: async ({ itemIds }: { itemIds: string[] }) => {
      const results = await Promise.allSettled(
        itemIds.map(async (itemId) =>
          unwrap(
            await api.DELETE(
              '/api/households/{householdId}/grocery-lists/{groceryListId}/items/{groceryItemId}',
              { params: { path: { householdId, groceryListId: listId, groceryItemId: itemId } } },
            ),
          ),
        ),
      )
      const failedIds = itemIds.filter((_, i) => {
        const r = results[i]
        // Already gone (deleted by someone else) counts as done.
        return r.status === 'rejected' && !(r.reason instanceof ApiError && r.reason.status === 404)
      })
      if (failedIds.length > 0) throw new ClearCheckedError(failedIds)
    },
    onMutate: async ({ itemIds }) => {
      const previous = await cache.begin(itemIds)
      for (const id of itemIds) cache.update((d) => removeItem(d, id))
      return { previous }
    },
    onError: (error, _variables, context) => {
      const previous = context?.previous ?? []
      const failed =
        error instanceof ClearCheckedError
          ? previous.filter((i) => error.failedIds.includes(i.id))
          : previous
      cache.restore(failed, error)
      toast.error('Några varor kunde inte tas bort.')
    },
  })
}
