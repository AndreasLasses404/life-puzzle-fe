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
