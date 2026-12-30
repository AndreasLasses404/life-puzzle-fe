import type {
  GroceryCategoryResponse,
  GroceryItemResponse,
  GroceryListDetailResponse,
  GroceryListResponse,
} from '@/shared/api/types'
import { UNCATEGORIZED_LABEL, categoryNames, sameCategoryName } from './groceryCategory'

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
    status: list.status,
    completedAtUtc: list.completedAtUtc,
    completedByMemberId: list.completedByMemberId,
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

/** Categories are kept in their stored order. */
const byPosition = (categories: GroceryCategoryResponse[]) =>
  categories.sort((a, b) => a.position - b.position)

/** Adds a category to the list or replaces the one with the same id. */
export function upsertCategory(detail: Detail, category: GroceryCategoryResponse): Detail {
  if (!detail || detail.id !== category.groceryListId) return detail
  const existing = detail.categories.find((c) => c.id === category.id)
  if (existing && existing.name === category.name && existing.position === category.position)
    return detail
  return {
    ...detail,
    categories: byPosition([...detail.categories.filter((c) => c.id !== category.id), category]),
  }
}

/**
 * Replaces the category with the same id and gives the items that had its old name (ignoring
 * case) the new one, so they stay in the category. Item timestamps are left alone: the server's
 * own item updates, if any, arrive through `upsertItem`.
 */
export function renameCategory(detail: Detail, category: GroceryCategoryResponse): Detail {
  if (!detail || detail.id !== category.groceryListId) return detail
  const existing = detail.categories.find((c) => c.id === category.id)
  if (!existing || existing.name === category.name) return detail
  const oldName = existing.name
  return {
    ...detail,
    categories: detail.categories.map((c) => (c.id === category.id ? category : c)),
    items: detail.items.map((i) =>
      i.category && sameCategoryName(i.category, oldName) ? { ...i, category: category.name } : i,
    ),
  }
}

export function removeCategory(detail: Detail, listId: string, categoryId: string): Detail {
  if (!detail || detail.id !== listId || !detail.categories.some((c) => c.id === categoryId))
    return detail
  return { ...detail, categories: detail.categories.filter((c) => c.id !== categoryId) }
}

/** All of the list's categories in their new order. */
export function replaceCategories(
  detail: Detail,
  listId: string,
  categories: readonly GroceryCategoryResponse[],
): Detail {
  if (!detail || detail.id !== listId) return detail
  const same =
    detail.categories.length === categories.length &&
    detail.categories.every((c, i) => {
      const next = categories[i]
      return c.id === next.id && c.name === next.name && c.position === next.position
    })
  return same ? detail : { ...detail, categories: byPosition([...categories]) }
}

/**
 * The list's categories in the order of `ids`, renumbered 0..n-1. Ids the list does not have are
 * skipped and categories left out keep their relative order at the end.
 */
export function applyCategoryOrder(detail: Detail, listId: string, ids: readonly string[]): Detail {
  if (!detail || detail.id !== listId) return detail
  const named = ids.flatMap((id) => detail.categories.find((c) => c.id === id) ?? [])
  const rest = detail.categories.filter((c) => !ids.includes(c.id))
  return replaceCategories(
    detail,
    listId,
    [...named, ...rest].map((c, position) => ({ ...c, position })),
  )
}

export interface CategoryGroup<T> {
  /** The list category's stored name; null for the last group (no category, or an unknown one). */
  category: string | null
  label: string
  items: T[]
}

/** Server order inside a group: position first, then oldest first. */
export function comparePosition(
  a: Pick<GroceryItemResponse, 'position' | 'createdAtUtc'>,
  b: Pick<GroceryItemResponse, 'position' | 'createdAtUtc'>,
): number {
  return a.position - b.position || time(a.createdAtUtc) - time(b.createdAtUtc)
}

/**
 * One group per category of the list in its stored order, empty ones included, matching item
 * categories ignoring case. Items without a category, or with one the list does not have, form a
 * last "Utan kategori" group, left out when empty. Items in a group are ordered by position, then
 * oldest first, whatever order they were cached in.
 */
export function groupByCategory<
  T extends { category?: string | null; position: number; createdAtUtc: string },
>(
  items: readonly T[],
  categories: readonly Pick<GroceryCategoryResponse, 'name' | 'position'>[],
): CategoryGroup<T>[] {
  const groups = categoryNames(categories).map((name): CategoryGroup<T> => ({
    category: name,
    label: name,
    items: [],
  }))
  const uncategorized: CategoryGroup<T> = {
    category: null,
    label: UNCATEGORIZED_LABEL,
    items: [],
  }
  for (const item of items) {
    const raw = item.category
    const group = raw ? groups.find((g) => sameCategoryName(g.label, raw)) : undefined
    ;(group ?? uncategorized).items.push(item)
  }
  if (uncategorized.items.length > 0) groups.push(uncategorized)
  for (const group of groups) group.items.sort(comparePosition)
  return groups
}

/** The items (ticked ones included) whose category is `name`, ignoring case. */
export function itemsInCategory<T extends { category?: string | null }>(
  items: readonly T[],
  name: string,
): T[] {
  return items.filter((i) => !!i.category && sameCategoryName(i.category, name))
}
