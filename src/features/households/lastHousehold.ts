const STORAGE_KEY = 'lp.lastHouseholdId'

export function getLastHouseholdId(): string | null {
  return localStorage.getItem(STORAGE_KEY)
}

export function setLastHouseholdId(id: string): void {
  localStorage.setItem(STORAGE_KEY, id)
}
