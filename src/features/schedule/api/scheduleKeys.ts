import { householdKeys } from '@/features/households/api/householdKeys'

export const scheduleKeys = {
  /** Prefix of every schedule query of the household; invalidate this after a change. */
  all: (householdId: string) => [...householdKeys.detail(householdId), 'schedule'] as const,
  /** Occurrences from `from` to `to` (both `YYYY-MM-DD`). */
  occurrences: (householdId: string, from: string, to: string) =>
    [...scheduleKeys.all(householdId), 'occurrences', from, to] as const,
  event: (householdId: string, eventId: string) =>
    [...scheduleKeys.all(householdId), 'event', eventId] as const,
}
