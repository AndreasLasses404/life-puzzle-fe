import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { addMonths, formatYearMonth, type YearMonth } from '@/shared/domain/yearMonth'
import { paths } from '@/shared/routes/paths'

interface Props {
  householdId: string
  ym: YearMonth
  children?: ReactNode
  actions?: ReactNode
}

export function MonthHeader({ householdId, ym, children, actions }: Props) {
  const href = (target: YearMonth) => paths.economyMonth(householdId, target)
  const arrow = 'rounded-md px-3 py-1 text-xl hover:bg-accent'
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center gap-2">
        <Link to={href(addMonths(ym, -1))} aria-label="Föregående månad" className={arrow}>
          ‹
        </Link>
        <h1 className="text-xl font-semibold">{formatYearMonth(ym)}</h1>
        <Link to={href(addMonths(ym, 1))} aria-label="Nästa månad" className={arrow}>
          ›
        </Link>
        {actions}
      </div>
      {children}
    </div>
  )
}
