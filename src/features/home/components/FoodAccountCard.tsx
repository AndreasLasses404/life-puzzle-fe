import { Link } from 'react-router-dom'
import type { MonthDetailResponse } from '@/shared/api/types'
import { formatSek } from '@/shared/domain/money'
import { cardTitle, smallCard } from './cardStyles'

/** This month's food budget and each member's share of it. */
export function FoodAccountCard({ month, to }: { month: MonthDetailResponse; to: string }) {
  return (
    <Link to={to} className={smallCard}>
      <span className={cardTitle}>Matkonto</span>
      <span className="text-[22px] font-extrabold tabular-nums">{formatSek(month.foodBudget)}</span>
      <span className="text-xs text-muted-foreground">
        {`per månad · ${formatSek(month.settlement.foodSharePerMember)} var`}
      </span>
    </Link>
  )
}
