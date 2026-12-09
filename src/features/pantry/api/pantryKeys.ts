import { householdKeys } from '@/features/households/api/householdKeys'

export const pantryKeys = {
  /** Root of everything pantry in a household; invalidating it refetches all pantry queries. */
  all: (householdId: string) => [...householdKeys.detail(householdId), 'pantry'] as const,
  /** Every item of the household (all pages), filtered per tab on the client. */
  list: (householdId: string) => [...pantryKeys.all(householdId), 'list'] as const,
  /** Items that are expiring soon or running low (Home's "Behöver åtgärd" card). */
  needsAttention: (householdId: string) =>
    [...pantryKeys.all(householdId), 'needs-attention'] as const,
  /** Mutation key of every item change; used to tell whether an item has one pending. */
  itemMutations: (householdId: string) =>
    [...pantryKeys.all(householdId), 'item-mutation'] as const,
}
