import type { MonthEntryResponse } from '@/shared/api/types'
import { planIncomeSave } from '../domain/incomeSavePlan'
import { useCreateEntry, useDeleteEntry, useUpdateEntry } from './useEntryMutations'

/**
 * Saves a member's single income figure over their income entries (see `planIncomeSave`).
 * The requests run one after another; it rejects with the first failure.
 */
export function useSaveIncome(householdId: string, monthId: string, memberId: string) {
  const create = useCreateEntry(householdId, monthId)
  const update = useUpdateEntry(householdId, monthId)
  const remove = useDeleteEntry(householdId, monthId)
  async function save(incomes: MonthEntryResponse[], amount: number) {
    for (const step of planIncomeSave(incomes, amount)) {
      if (step.type === 'create') {
        await create.mutateAsync({
          kind: 'income',
          memberId,
          description: step.description,
          amount: step.amount,
        })
      } else if (step.type === 'update') {
        await update.mutateAsync({
          kind: 'income',
          entryId: step.entry.id,
          memberId: step.entry.memberId,
          description: step.entry.description,
          amount: step.amount,
        })
      } else {
        await remove.mutateAsync({ kind: 'income', entryId: step.entry.id })
      }
    }
  }
  return { save, isPending: create.isPending || update.isPending || remove.isPending }
}
