import { getItem, removeItem, setItem } from '@/shared/lib/safeStorage'

const STORAGE_KEY = 'lp.lastHouseholdId'

export function getLastHouseholdId(): string | null {
  return getItem(STORAGE_KEY)
}

export function setLastHouseholdId(id: string): void {
  setItem(STORAGE_KEY, id)
}

export function clearLastHouseholdId(id: string): void {
  if (getItem(STORAGE_KEY) === id) removeItem(STORAGE_KEY)
}
