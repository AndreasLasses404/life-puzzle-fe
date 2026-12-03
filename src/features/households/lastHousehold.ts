const STORAGE_KEY = 'lp.lastHouseholdId'

// Storage can be unavailable (private mode, quota, blocked); the preference is optional.
export function getLastHouseholdId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export function setLastHouseholdId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    // ignore
  }
}

export function clearLastHouseholdId(id: string): void {
  try {
    if (localStorage.getItem(STORAGE_KEY) === id) localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
