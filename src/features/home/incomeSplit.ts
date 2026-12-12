import type { SettlementResponse } from '@/shared/api/types'

export type MemberSettlement = SettlementResponse['members'][number]

export type SplitKey = 'expenses' | 'food' | 'left'

export interface SplitPart {
  key: SplitKey
  label: string
  amount: number
  /** Share of income, rounded on its own (so the parts need not add up to 100). */
  percent: number
  /** Share of the bar's width, 0–1. Negative amounts take no width; the rest fill the bar. */
  barFraction: number
}

const labels: Record<SplitKey, string> = {
  expenses: 'Dina utgifter',
  food: 'Matkonto',
  left: 'Kvar före överföring',
}

/**
 * How a member's income splits into expenses, food-account transfer and what is left before
 * transfers. Returns null when there is no income to split.
 */
export function incomeSplit(member: MemberSettlement): SplitPart[] | null {
  const income = member.totalIncome
  if (!(income > 0)) return null
  const amounts: [SplitKey, number][] = [
    ['expenses', member.totalExpenses],
    ['food', member.foodAccountTransfer],
    ['left', member.leftOver],
  ]
  const barTotal = amounts.reduce((sum, [, amount]) => sum + Math.max(amount, 0), 0)
  return amounts.map(([key, amount]) => ({
    key,
    label: labels[key],
    amount,
    // `|| 0` avoids a "-0" for tiny negative shares.
    percent: Math.round((amount / income) * 100) || 0,
    barFraction: barTotal > 0 ? Math.max(amount, 0) / barTotal : 0,
  }))
}
