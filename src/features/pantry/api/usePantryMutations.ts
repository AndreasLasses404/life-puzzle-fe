import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { ApiError, unwrap } from '@/shared/api/apiError'
import type { CreatePantryItemRequest, PantryItemResponse } from '@/shared/api/types'
import type { ApiClient } from '@/shared/api/client'
import { useApi } from '@/shared/api/useApi'
import { adjustQuantity, removePantryItem, upsertPantryItem } from '../domain/pantryCache'
import { pantryKeys } from './pantryKeys'
import { invalidateNeedsAttention, pantryItemMutations, updatePantryList } from './pantryListCache'

export const CHANGED_CONCURRENTLY = 'PantryItem.ChangedConcurrently'

export const isChangedConcurrently = (error: unknown) =>
  error instanceof ApiError && (error.errorCode === CHANGED_CONCURRENTLY || error.status === 409)

const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404

export interface UpdateItemVariables extends CreatePantryItemRequest {
  itemId: string
}

/** Adjustments of one item run one after the other, so quick taps do not conflict with each other. */
const queues = new WeakMap<QueryClient, Map<string, Promise<unknown>>>()

function enqueue<T>(queryClient: QueryClient, itemId: string, task: () => Promise<T>): Promise<T> {
  let perItem = queues.get(queryClient)
  if (!perItem) queues.set(queryClient, (perItem = new Map()))
  const run = (perItem.get(itemId) ?? Promise.resolve()).then(task)
  const tail = run.then(
    () => undefined,
    () => undefined,
  )
  perItem.set(itemId, tail)
  void tail.then(() => {
    if (perItem.get(itemId) === tail) perItem.delete(itemId)
  })
  return run
}

/** Shared cache plumbing of the pantry mutations. */
function usePantryCache(householdId: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  const listKey = pantryKeys.list(householdId)
  const update = (
    fn: (items: PantryItemResponse[] | undefined) => PantryItemResponse[] | undefined,
  ) => updatePantryList(queryClient, householdId, fn)

  const getItem = async (itemId: string) =>
    unwrap(
      await api.GET('/api/households/{householdId}/pantry-items/{pantryItemId}', {
        params: { path: { householdId, pantryItemId: itemId } },
      }),
    )

  /** Fetches the item and puts the server's version in the list; falls back to refetching the list. */
  const refetchItem = async (itemId: string): Promise<PantryItemResponse | undefined> => {
    try {
      const item = await getItem(itemId)
      update((items) => upsertPantryItem(items, item, { force: true }))
      return item
    } catch {
      void queryClient.invalidateQueries({ queryKey: listKey })
      return undefined
    }
  }

  return {
    api,
    queryClient,
    mutationKey: pantryKeys.itemMutations(householdId),
    update,
    refetchItem,
    /** The item is gone (or no longer ours): drop it from view and let the list catch up. */
    forget(itemId: string) {
      update((items) => removePantryItem(items, itemId))
      void queryClient.invalidateQueries({ queryKey: listKey })
      void invalidateNeedsAttention(queryClient, householdId)
    },
    changed: () => invalidateNeedsAttention(queryClient, householdId),
    /**
     * Id of the newest change to the item. Taken in onMutate it is the running mutation's own id;
     * on settle, a different value means a later change owns the item's final state, whatever
     * order the responses arrive in.
     */
    latestChange: (itemId: string) =>
      Math.max(
        0,
        ...pantryItemMutations(queryClient, householdId)
          .filter((m) => (m.state.variables as { itemId?: string } | undefined)?.itemId === itemId)
          .map((m) => m.mutationId),
      ),
  }
}

export function useCreatePantryItem(householdId: string) {
  const cache = usePantryCache(householdId)
  return useMutation({
    mutationFn: async (body: CreatePantryItemRequest) =>
      unwrap(
        await cache.api.POST('/api/households/{householdId}/pantry-items', {
          params: { path: { householdId } },
          body,
        }),
      ),
    onSuccess: (item) => {
      cache.update((items) => upsertPantryItem(items, item, { force: true }))
      void cache.changed()
    },
  })
}

/** Saves the form. Not optimistic: the sheet stays open until the server has accepted it. */
export function useUpdatePantryItem(householdId: string) {
  const cache = usePantryCache(householdId)
  return useMutation({
    mutationKey: cache.mutationKey,
    mutationFn: async ({ itemId, ...body }: UpdateItemVariables) =>
      unwrap(
        await cache.api.PUT('/api/households/{householdId}/pantry-items/{pantryItemId}', {
          params: { path: { householdId, pantryItemId: itemId } },
          body,
        }),
      ),
    onSuccess: (item) => {
      cache.update((items) => upsertPantryItem(items, item, { force: true }))
      void cache.changed()
    },
    onError: async (error, { itemId }) => {
      if (isNotFound(error)) cache.forget(itemId)
      else if (isChangedConcurrently(error)) await cache.refetchItem(itemId)
    },
  })
}

export function useDeletePantryItem(householdId: string) {
  const cache = usePantryCache(householdId)
  return useMutation({
    mutationKey: cache.mutationKey,
    mutationFn: async ({ itemId }: { itemId: string }) => {
      unwrap(
        await cache.api.DELETE('/api/households/{householdId}/pantry-items/{pantryItemId}', {
          params: { path: { householdId, pantryItemId: itemId } },
        }),
      )
    },
    onSuccess: (_data, { itemId }) => {
      cache.update((items) => removePantryItem(items, itemId))
      void cache.changed()
    },
    onError: async (error, { itemId }) => {
      if (isNotFound(error)) cache.forget(itemId)
      else if (isChangedConcurrently(error)) await cache.refetchItem(itemId)
    },
  })
}

async function postAdjustment(api: ApiClient, householdId: string, itemId: string, delta: number) {
  return unwrap(
    await api.POST('/api/households/{householdId}/pantry-items/{pantryItemId}/adjustments', {
      params: { path: { householdId, pantryItemId: itemId } },
      body: { delta },
    }),
  )
}

/**
 * Adds `delta` (+1 / -1) to an item's quantity; the new quantity shows at once. When someone else
 * changed the item at the same time (409) it is refetched and the same delta tried once more; if
 * that fails too, the server's quantity is shown again and the error toast appears.
 */
export function useAdjustPantryItem(householdId: string) {
  const cache = usePantryCache(householdId)
  const { api, queryClient } = cache
  const listKey = pantryKeys.list(householdId)
  return useMutation({
    mutationKey: cache.mutationKey,
    mutationFn: ({ itemId, delta }: { itemId: string; delta: number }) =>
      enqueue(queryClient, itemId, async () => {
        try {
          return await postAdjustment(api, householdId, itemId, delta)
        } catch (error) {
          if (!isChangedConcurrently(error)) throw error
          await cache.refetchItem(itemId)
          return postAdjustment(api, householdId, itemId, delta)
        }
      }),
    onMutate: async ({ itemId, delta }) => {
      const change = cache.latestChange(itemId)
      await queryClient.cancelQueries({ queryKey: listKey })
      const previous = queryClient
        .getQueryData<PantryItemResponse[]>(listKey)
        ?.find((i) => i.id === itemId)
      queryClient.setQueryData<PantryItemResponse[]>(listKey, (items) =>
        adjustQuantity(items, itemId, delta),
      )
      return { previous, change }
    },
    onSuccess: (item, { itemId }, context) => {
      if (cache.latestChange(itemId) === context.change)
        cache.update((items) => upsertPantryItem(items, item, { force: true }))
      void cache.changed()
    },
    onError: async (error, { itemId }, context) => {
      if (cache.latestChange(itemId) !== context?.change) return
      if (isNotFound(error)) return cache.forget(itemId)
      // Show what the server has; without an answer fall back to what was shown before.
      const server = await cache.refetchItem(itemId)
      const previous = context?.previous
      if (!server && previous)
        cache.update((items) => upsertPantryItem(items, previous, { force: true }))
    },
  })
}
