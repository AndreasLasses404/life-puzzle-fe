import { Link } from 'react-router-dom'
import type { MonthDetailResponse } from '@/shared/api/types'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { cardTitle, smallCard } from './cardStyles'

/** This month's total household income, how many earn it and what the household spends. */
export function HouseholdIncomeCard({ month, to }: { month: MonthDetailResponse; to: string }) {
  const formatMoney = useFormatMoney()
  const { members } = month.settlement
  const income = members.reduce((sum, m) => sum + m.totalIncome, 0)
  const expenses = members.reduce((sum, m) => sum + m.totalExpenses, 0)
  const earners = members.filter((m) => m.totalIncome > 0).length
  return (
    <Link to={to} className={smallCard}>
      <span className={cardTitle}>Hushållets inkomst</span>
      <span className="text-[22px] font-extrabold tabular-nums">{formatMoney(income)}</span>
      <span className="text-xs text-muted-foreground">
        {`${earners} inkomsttagare · ${formatMoney(expenses)} utgifter`}
      </span>
    </Link>
  )
}
