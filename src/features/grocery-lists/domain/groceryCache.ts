import type {
  GroceryItemResponse,
  GroceryListDetailResponse,
  GroceryListResponse,
} from '@/shared/api/types'

/**
 * Pure updates of the cached grocery data, shared by mutation results and realtime events.
 * They never create a cache entry (undefined stays undefined) and return the same reference
 * when nothing changes, so applying an event twice is harmless.
 */
type Lists = GroceryListResponse[] | undefined
type Detail = GroceryListDetailResponse | undefined

const time = (iso: string) => Date.parse(iso)
const stamp = (item: GroceryItemResponse) => time(item.updatedAtUtc ?? item.createdAtUtc)

/** Inserts `value` into `values` (sorted by `key`) or replaces the element with the same id. */
function upsertSorted<T extends { id: string }>(
  values: readonly T[],
  value: T,
  before: (a: T, b: T) => boolean,
): T[] {
  const without = values.filter((v) => v.id !== value.id)
  const index = without.findIndex((v) => before(value, v))
  return index === -1
    ? [...without, value]
    : [...without.slice(0, index), value, ...without.slice(index)]
}

/** Lists are newest first. */
export function upsertList(lists: Lists, list: GroceryListResponse): Lists {
  if (!lists) return lists
  const existing = lists.findIndex((l) => l.id === list.id)
  if (existing !== -1) return lists.map((l, i) => (i === existing ? list : l))
  return upsertSorted(lists, list, (a, b) => time(a.createdAtUtc) > time(b.createdAtUtc))
}

export function removeList(lists: Lists, listId: string): Lists {
  if (!lists || !lists.some((l) => l.id === listId)) return lists
  return lists.filter((l) => l.id !== listId)
}

export function applyListToDetail(detail: Detail, list: GroceryListResponse): Detail {
  if (!detail || detail.id !== list.id) return detail
  return {
    ...detail,
    name: list.name,
    updatedAtUtc: list.updatedAtUtc,
    shopperMemberId: list.shopperMemberId,
  }
}

/**
 * Items are oldest first. Without `force`, an incoming item older than the cached one is ignored,
 * so a late event cannot undo a newer change.
 */
export function upsertItem(
  detail: Detail,
  item: GroceryItemResponse,
  { force = false }: { force?: boolean } = {},
): Detail {
  if (!detail || detail.id !== item.groceryListId) return detail
  const existing = detail.items.findIndex((i) => i.id === item.id)
  if (existing !== -1) {
    if (!force && stamp(detail.items[existing]) > stamp(item)) return detail
    return { ...detail, items: detail.items.map((i, idx) => (idx === existing ? item : i)) }
  }
  const items = upsertSorted(
    detail.items,
    item,
    (a, b) => time(a.createdAtUtc) < time(b.createdAtUtc),
  )
  return { ...detail, items }
}

export function removeItem(detail: Detail, itemId: string): Detail {
  if (!detail || !detail.items.some((i) => i.id === itemId)) return detail
  return { ...detail, items: detail.items.filter((i) => i.id !== itemId) }
}

export function partitionItems(items: readonly GroceryItemResponse[]): {
  toBuy: GroceryItemResponse[]
  checked: GroceryItemResponse[]
} {
  return {
    toBuy: items.filter((i) => !i.isChecked),
    checked: items.filter((i) => i.isChecked),
  }
}
