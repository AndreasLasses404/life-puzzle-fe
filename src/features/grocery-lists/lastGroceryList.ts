import { getItem, removeItem, setItem } from '@/shared/lib/safeStorage'

const key = (householdId: string) => `lp.lastGroceryList.${householdId}`

export function getLastGroceryListId(householdId: string): string | null {
  return getItem(key(householdId))
}

export function setLastGroceryListId(householdId: string, listId: string): void {
  setItem(key(householdId), listId)
}

export function clearLastGroceryListId(householdId: string, listId: string): void {
  if (getItem(key(householdId)) === listId) removeItem(key(householdId))
}

/** The list to open by default: the last used one if it still exists, else the newest (lists come newest first). */
export function pickDefaultList<T extends { id: string }>(
  lists: readonly T[],
  lastId: string | null,
): T | undefined {
  return lists.find((l) => l.id === lastId) ?? lists[0]
}
