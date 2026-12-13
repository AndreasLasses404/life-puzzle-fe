import { useQuery } from '@tanstack/react-query'
import { unwrap } from '@/shared/api/apiError'
import type { PantryItemResponse } from '@/shared/api/types'
import { useApi } from '@/shared/api/useApi'
import { pantryKeys } from './pantryKeys'

/** The API's maximum page size. */
const PAGE_SIZE = 100

/**
 * Every item of the household. Follows pages until all `totalCount` items are fetched (or a page
 * brings nothing new, e.g. because items moved between pages while fetching).
 */
export function usePantryItems(householdId: string) {
  const api = useApi()
  return useQuery({
    queryKey: pantryKeys.list(householdId),
    // Expiry changes with time, without any event: always look again when the page opens.
    refetchOnMount: 'always',
    queryFn: async (): Promise<PantryItemResponse[]> => {
      const items = new Map<string, PantryItemResponse>()
      for (let page = 1; ; page += 1) {
        const response = unwrap(
          await api.GET('/api/households/{householdId}/pantry-items', {
            params: { path: { householdId }, query: { page, pageSize: PAGE_SIZE } },
          }),
        )
        const before = items.size
        for (const item of response.items) items.set(item.id, item)
        if (items.size >= response.totalCount || items.size === before) break
      }
      return [...items.values()]
    },
  })
}

/** Items running low, with how many there are in all. Fetched only while `enabled`. */
export function useLowStockItems(householdId: string, { enabled = true } = {}) {
  const api = useApi()
  return useQuery({
    enabled,
    queryKey: pantryKeys.lowStock(householdId),
    queryFn: async (): Promise<{ items: PantryItemResponse[]; totalCount: number }> => {
      const { items, totalCount } = unwrap(
        await api.GET('/api/households/{householdId}/pantry-items', {
          params: {
            path: { householdId },
            query: { lowStock: true, page: 1, pageSize: PAGE_SIZE },
          },
        }),
      )
      return { items, totalCount }
    },
  })
}

/** Items that are expiring soon or running low, with how many there are in all. */
export function useNeedsAttention(householdId: string) {
  const api = useApi()
  return useQuery({
    queryKey: pantryKeys.needsAttention(householdId),
    refetchOnMount: 'always',
    queryFn: async (): Promise<{ items: PantryItemResponse[]; totalCount: number }> => {
      const { items, totalCount } = unwrap(
        await api.GET('/api/households/{householdId}/pantry-items', {
          params: {
            path: { householdId },
            query: { needsAttention: true, page: 1, pageSize: PAGE_SIZE },
          },
        }),
      )
      return { items, totalCount }
    },
  })
}
