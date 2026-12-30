import type { MonthEntryResponse } from '@/shared/api/types'

export const DEFAULT_INCOME_DESCRIPTION = 'Lön'

export type IncomeSaveStep =
  | { type: 'create'; description: string; amount: number }
  | { type: 'update'; entry: MonthEntryResponse; amount: number }
  | { type: 'delete'; entry: MonthEntryResponse }

/** What a member's income entries add up to, rounded to cents. */
export function totalAmount(entries: MonthEntryResponse[]): number {
  return Math.round(entries.reduce((sum, e) => sum + e.amount, 0) * 100) / 100
}

/**
 * The requests that make a member's income entries add up to `amount` while the page shows a single
 * income field: none creates "Lön"; one is updated; with several the oldest is updated and the rest
 * deleted. An amount of 0 deletes them all. Nothing to do when the total already matches.
 */
export function planIncomeSave(incomes: MonthEntryResponse[], amount: number): IncomeSaveStep[] {
  if (totalAmount(incomes) === amount) return []
  if (amount === 0) return incomes.map((entry) => ({ type: 'delete', entry }))
  const [oldest, ...rest] = [...incomes].sort((a, b) =>
    a.createdAtUtc.localeCompare(b.createdAtUtc),
  )
  if (!oldest) return [{ type: 'create', description: DEFAULT_INCOME_DESCRIPTION, amount }]
  return [
    { type: 'update', entry: oldest, amount },
    ...rest.map((entry): IncomeSaveStep => ({ type: 'delete', entry })),
  ]
}
