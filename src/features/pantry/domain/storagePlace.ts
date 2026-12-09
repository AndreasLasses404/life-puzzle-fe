/** Where an item is kept. The API types the field as a plain string with these values. */
export const STORAGE_PLACES = ['Fridge', 'Freezer', 'Cupboard'] as const
export type StoragePlace = (typeof STORAGE_PLACES)[number]

export const storagePlaceLabels: Record<StoragePlace, string> = {
  Fridge: 'Kyl',
  Freezer: 'Frys',
  Cupboard: 'Skåp',
}

export function isStoragePlace(value: unknown): value is StoragePlace {
  return typeof value === 'string' && (STORAGE_PLACES as readonly string[]).includes(value)
}

/** Swedish name of a storage place; empty for none or an unknown value. */
export function storagePlaceLabel(value: string | null | undefined): string {
  return isStoragePlace(value) ? storagePlaceLabels[value] : ''
}

/** The pantry page's filter: every item, or one storage place. */
export type StorageTab = 'all' | StoragePlace

export const storageTabs: readonly { value: StorageTab; label: string }[] = [
  { value: 'all', label: 'Alla' },
  ...STORAGE_PLACES.map((value) => ({ value, label: storagePlaceLabels[value] })),
]
