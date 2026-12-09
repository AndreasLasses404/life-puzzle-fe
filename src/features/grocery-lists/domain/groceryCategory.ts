/**
 * Aisle categories of a grocery item, in store order. The backend enum GroceryCategory has no
 * OpenAPI enum, so this is the one hand-written copy; the API takes and returns the string names.
 */
export const GROCERY_CATEGORIES = [
  { value: 'Produce', label: 'Frukt & grönt' },
  { value: 'Bakery', label: 'Bröd' },
  { value: 'MeatAndFish', label: 'Kött & fisk' },
  { value: 'Dairy', label: 'Mejeri' },
  { value: 'Frozen', label: 'Fryst' },
  { value: 'DryGoods', label: 'Skafferi' },
  { value: 'Snacks', label: 'Godis & snacks' },
  { value: 'Drinks', label: 'Dryck' },
  { value: 'Household', label: 'Hushåll' },
  { value: 'Other', label: 'Övrigt' },
] as const

export type GroceryCategory = (typeof GROCERY_CATEGORIES)[number]['value']

export const GROCERY_CATEGORY_VALUES = GROCERY_CATEGORIES.map((c) => c.value) as [
  GroceryCategory,
  ...GroceryCategory[],
]

/** Form value of the "no category" option (a select item cannot have an empty value). */
export const NO_CATEGORY = 'none'
export const NO_CATEGORY_LABEL = 'Ingen kategori'
/** Heading of the last group: items without a category, or with one this app does not know. */
export const UNCATEGORIZED_LABEL = 'Utan kategori'

export function categoryLabel(category: GroceryCategory): string {
  return GROCERY_CATEGORIES.find((c) => c.value === category)?.label ?? category
}

/** Matches a value read from the API to a known category, ignoring case; null if none/unknown. */
export function parseGroceryCategory(raw: string | null | undefined): GroceryCategory | null {
  if (!raw) return null
  const wanted = raw.toLowerCase()
  return GROCERY_CATEGORIES.find((c) => c.value.toLowerCase() === wanted)?.value ?? null
}
