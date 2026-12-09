import type { PantryItemResponse } from '@/shared/api/types'
import { isStoragePlace, type StorageTab } from './storagePlace'

/**
 * Pure updates of the cached pantry list, shared by mutation results and realtime events. They
 * never create a cache entry (undefined stays undefined) and return the same reference when
 * nothing changes, so applying an event twice is harmless.
 */
type Items = PantryItemResponse[] | undefined

const stamp = (item: PantryItemResponse) => Date.parse(item.updatedAtUtc ?? item.createdAtUtc)
const byName = (a: PantryItemResponse, b: PantryItemResponse) =>
  a.name.localeCompare(b.name, 'sv', { sensitivity: 'base' })

/**
 * Replaces the item in place, or inserts a new one by name. Without `force`, an incoming item
 * older than the cached one is ignored, so a late event cannot undo a newer change.
 */
export function upsertPantryItem(
  items: Items,
  item: PantryItemResponse,
  { force = false }: { force?: boolean } = {},
): Items {
  if (!items) return items
  const existing = items.findIndex((i) => i.id === item.id)
  if (existing !== -1) {
    if (!force && stamp(items[existing]) > stamp(item)) return items
    return items.map((i, index) => (index === existing ? item : i))
  }
  const at = items.findIndex((i) => byName(item, i) < 0)
  return at === -1 ? [...items, item] : [...items.slice(0, at), item, ...items.slice(at)]
}

export function removePantryItem(items: Items, itemId: string): Items {
  if (!items || !items.some((i) => i.id === itemId)) return items
  return items.filter((i) => i.id !== itemId)
}

/** Adds `delta` to the quantity, never below 0 (the API's rule too). */
export function adjustQuantity(items: Items, itemId: string, delta: number): Items {
  if (!items || !items.some((i) => i.id === itemId)) return items
  return items.map((i) =>
    i.id === itemId ? { ...i, quantity: Math.max(0, i.quantity + delta) } : i,
  )
}

/** The items of one tab. Items without a storage place only show under "Alla". */
export function filterByStorage(
  items: readonly PantryItemResponse[],
  tab: StorageTab,
): PantryItemResponse[] {
  if (tab === 'all') return [...items]
  return items.filter((i) => isStoragePlace(i.storagePlace) && i.storagePlace === tab)
}

export const isExpired = (item: Pick<PantryItemResponse, 'daysUntilExpiry'>) =>
  item.daysUntilExpiry !== null && item.daysUntilExpiry !== undefined && item.daysUntilExpiry < 0

/**
 * The rows of Home's attention card: expiring items first (soonest, expired first), then the
 * ones that are only running low. An item that is both counts as expiring.
 */
export function selectAttentionRows(
  items: readonly PantryItemResponse[],
  limit: number,
): PantryItemResponse[] {
  const days = (i: PantryItemResponse) => i.daysUntilExpiry ?? Number.MAX_SAFE_INTEGER
  const expiring = items.filter((i) => i.isExpiringSoon).sort((a, b) => days(a) - days(b))
  const lowStock = items.filter((i) => !i.isExpiringSoon && i.isLowStock)
  return [...expiring, ...lowStock].slice(0, limit)
}

/** "2" or "1,5": plain decimals with a comma, no digit grouping. */
export function formatQuantity(quantity: number): string {
  return new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 3, useGrouping: false }).format(
    quantity,
  )
}
