import type { GroceryCategoryResponse, GroceryItemResponse } from '@/shared/api/types'

/**
 * A list's categories are free text made by its users (GroceryCategoryResponse). Items name their
 * category by its stored name; the backend tells category names apart ignoring case.
 */
export const NO_CATEGORY_LABEL = 'Ingen kategori'
/** Heading of the last group: items without a category, or with one the list does not have. */
export const UNCATEGORIZED_LABEL = 'Utan kategori'

/** Same category name ignoring case, like the backend. */
export const sameCategoryName = (a: string, b: string): boolean =>
  a.toUpperCase() === b.toUpperCase()

/** The list's category names in their stored order. */
export function categoryNames(
  categories: readonly Pick<GroceryCategoryResponse, 'name' | 'position'>[],
): string[] {
  return [...categories].sort((a, b) => a.position - b.position).map((c) => c.name)
}

export type NewCategory = { kind: 'blank' } | { kind: 'duplicate' } | { kind: 'ok'; name: string }

/** A typed category name: blank, already on the list (ignoring case), or the trimmed name to add. */
export function checkNewCategory(existing: readonly string[], typed: string): NewCategory {
  const name = typed.trim()
  if (!name) return { kind: 'blank' }
  if (existing.some((n) => sameCategoryName(n, name))) return { kind: 'duplicate' }
  return { kind: 'ok', name }
}

/** "Tom" with no items, "N kvar" while N are unticked, "Allt klart" when all are ticked. */
export function categoryStatus(items: readonly Pick<GroceryItemResponse, 'isChecked'>[]): string {
  if (items.length === 0) return 'Tom'
  const left = items.filter((i) => !i.isChecked).length
  return left > 0 ? `${left} kvar` : 'Allt klart'
}

/**
 * Select option values. A select item cannot have an empty value and a category may be named
 * anything ("none" included), so category values carry a prefix the "no category" value lacks.
 */
export const NO_CATEGORY_OPTION = 'no-category'
const CATEGORY_PREFIX = 'category:'
export const categoryOption = (name: string): string => `${CATEGORY_PREFIX}${name}`

/** The category an option value stands for: a name, null for none, undefined for no choice. */
export function optionCategory(value: string | undefined): string | null | undefined {
  if (value === NO_CATEGORY_OPTION) return null
  if (value?.startsWith(CATEGORY_PREFIX)) return value.slice(CATEGORY_PREFIX.length)
  return undefined
}

/** Longest item name the backend accepts. */
export const MAX_ITEM_NAME_LENGTH = 200

export type NewItem =
  { kind: 'blank' } | { kind: 'duplicate' } | { kind: 'too-long' } | { kind: 'ok'; name: string }

/**
 * A typed item name for one category: blank, longer than the backend allows, already among the
 * category's item names (ignoring case and surrounding whitespace), or the trimmed name to add.
 */
export function checkNewItem(existingNames: readonly string[], typed: string): NewItem {
  const name = typed.trim()
  if (!name) return { kind: 'blank' }
  if (name.length > MAX_ITEM_NAME_LENGTH) return { kind: 'too-long' }
  if (existingNames.some((n) => sameCategoryName(n.trim(), name))) return { kind: 'duplicate' }
  return { kind: 'ok', name }
}
