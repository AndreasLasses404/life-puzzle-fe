import { householdKeys } from '@/features/households/api/householdKeys'

export const memberKeys = {
  list: (householdId: string) => householdKeys.members(householdId),
}
