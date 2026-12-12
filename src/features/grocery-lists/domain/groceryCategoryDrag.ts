import type { GroceryCategoryResponse } from '@/shared/api/types'

/**
 * Dragging a category to a new place in the list's order. Only the list's real categories take
 * part: a drop position is a slot among the *other* categories (the dragged one left out), so it is
 * always between two real categories or at either end of them. It is never inside a category's
 * items, and never after "Utan kategori", which is no category of the list and always comes last.
 */
type Category = Pick<GroceryCategoryResponse, 'id' | 'name'>

const others = (categories: readonly Category[], categoryId: string) =>
  categories.filter((c) => c.id !== categoryId)

/** The slot the category occupies now: the drop that changes nothing. Null for an unknown id. */
export function originalCategorySlot(
  categories: readonly Category[],
  categoryId: string,
): number | null {
  const index = categories.findIndex((c) => c.id === categoryId)
  return index === -1 ? null : index
}

/** 0..n-1 for n categories: the number of the other categories in front of the dragged one. */
export function clampCategorySlot(
  categories: readonly Category[],
  categoryId: string,
  slot: number,
): number {
  return Math.max(0, Math.min(slot, others(categories, categoryId).length))
}

/**
 * The category ids in their new order for dropping `categoryId` at `slot`, all of the list's
 * categories included (the endpoint wants exactly those). Null when the category stays in place or
 * is not on the list.
 */
export function planCategoryDrop(
  categories: readonly Category[],
  categoryId: string,
  slot: number,
): string[] | null {
  const from = originalCategorySlot(categories, categoryId)
  if (from === null) return null
  const to = clampCategorySlot(categories, categoryId, slot)
  if (to === from) return null
  const ids = others(categories, categoryId).map((c) => c.id)
  ids.splice(to, 0, categoryId)
  return ids
}

/** One slot up (-1) or down (+1); null at the first or last place. */
export function stepCategorySlot(
  categories: readonly Category[],
  categoryId: string,
  from: number,
  direction: -1 | 1,
): number | null {
  const max = others(categories, categoryId).length
  const next = clampCategorySlot(categories, categoryId, from) + direction
  return next < 0 || next > max ? null : next
}

/** "plats 2 av 4": where the category lands, counted with the category itself. */
export function describeCategorySlot(
  categories: readonly Category[],
  categoryId: string,
  slot: number,
): string {
  const total = others(categories, categoryId).length + 1
  return `plats ${clampCategorySlot(categories, categoryId, slot) + 1} av ${total}`
}
