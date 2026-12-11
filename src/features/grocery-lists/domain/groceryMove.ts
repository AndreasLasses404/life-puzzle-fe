import type {
  GroceryCategoryResponse,
  GroceryItemResponse,
  GroceryListDetailResponse,
} from '@/shared/api/types'
import { comparePosition } from './groceryCache'

/**
 * Moving an item the way the backend does (MoveGroceryItem). The server keeps one ordered group per
 * (list, raw category value): items without a category form one, and a category the app does not
 * know is a group of its own. A group holds ticked items too, and its positions may have gaps.
 */
type Detail = GroceryListDetailResponse | undefined

/** The raw category the server groups by: null for an item without one. */
export const rawCategory = (item: Pick<GroceryItemResponse, 'category'>): string | null =>
  item.category ?? null

/**
 * The id to send as `categoryId` for a move into the group named `category`: the list's category with
 * that name, or null for no category. Undefined when the list has no such category.
 */
export function categoryIdFor(
  categories: readonly Pick<GroceryCategoryResponse, 'id' | 'name'>[],
  category: string | null,
): string | null | undefined {
  if (category === null) return null
  return categories.find((c) => c.name === category)?.id
}

/** The items of one server group in server order. */
export function serverGroup(
  items: readonly GroceryItemResponse[],
  category: string | null,
): GroceryItemResponse[] {
  return items.filter((i) => rawCategory(i) === category).sort(comparePosition)
}

/**
 * The index to send to MoveGroceryItem for dropping `movedId` into the group of `category`, in front
 * of the item `beforeId` (null: at the end). The index counts the server group without the moved
 * item, ticked items included, never a neighbour's `position` (positions have gaps).
 */
export function dropIndex(
  items: readonly GroceryItemResponse[],
  movedId: string,
  category: string | null,
  beforeId: string | null,
): number {
  const group = serverGroup(items, category).filter((i) => i.id !== movedId)
  const before = beforeId === null ? undefined : items.find((i) => i.id === beforeId)
  if (!before || before.id === movedId) return group.length
  // An item of another raw group (the shown "Utan kategori" mixes them) is placed by its server order.
  return group.filter((i) => comparePosition(i, before) < 0).length
}

const numbered = (group: readonly GroceryItemResponse[]): Map<string, GroceryItemResponse> =>
  new Map(group.map((item, position) => [item.id, { ...item, position }]))

/**
 * Applies a move to the cached list like the server: the item takes `category`, that group is
 * renumbered 0..n-1 with the item at `position` (last when past the end), and the group it left is
 * renumbered too when the category changed. Returns the same reference when nothing changes.
 */
export function applyMove(
  detail: Detail,
  itemId: string,
  category: string | null,
  position: number,
): Detail {
  const moved = detail?.items.find((i) => i.id === itemId)
  if (!detail || !moved) return detail
  const source = rawCategory(moved)
  const target = serverGroup(detail.items, category).filter((i) => i.id !== itemId)
  target.splice(Math.max(0, Math.min(position, target.length)), 0, { ...moved, category })
  const updated = numbered(target)
  if (source !== category) {
    const left = serverGroup(detail.items, source).filter((i) => i.id !== itemId)
    for (const [id, item] of numbered(left)) updated.set(id, item)
  }
  let changed = false
  const items = detail.items.map((item) => {
    const next = updated.get(item.id)
    if (!next || (next.position === item.position && rawCategory(next) === rawCategory(item)))
      return item
    changed = true
    return next
  })
  return changed ? { ...detail, items } : detail
}

/** Every item of the two server groups a move from `source` to `target` can change. */
export function affectedItems(
  items: readonly GroceryItemResponse[],
  source: string | null,
  target: string | null,
): GroceryItemResponse[] {
  return items.filter((i) => rawCategory(i) === source || rawCategory(i) === target)
}
