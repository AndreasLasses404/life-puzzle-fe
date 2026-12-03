import { householdKeys } from '@/features/households/api/householdKeys'

export const monthKeys = {
  list: (householdId: string) => [...householdKeys.detail(householdId), 'months'] as const,
  detail: (householdId: string, monthId: string) =>
    [...householdKeys.detail(householdId), 'months', monthId] as const,
}
