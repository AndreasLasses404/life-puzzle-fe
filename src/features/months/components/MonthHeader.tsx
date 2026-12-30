import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addMonths, formatYearMonth, type YearMonth } from '@/shared/domain/yearMonth'
import { paths } from '@/shared/routes/paths'

interface Props {
  householdId: string
  ym: YearMonth
  /** The month's status text, e.g. "Öppen" or "Avräknad 5 december". */
  statusLabel?: string
  children?: ReactNode
  actions?: ReactNode
}

const arrow = 'flex size-11 items-center justify-center rounded-xl hover:bg-accent'

/** Month stepper card: ‹ month ›, the month's menu beside it, and the food budget line under it. */
export function MonthHeader({ householdId, ym, statusLabel, children, actions }: Props) {
  const href = (target: YearMonth) => paths.economyMonth(householdId, target)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-44 flex-1 items-center rounded-[14px] bg-card p-0.5">
          <Link to={href(addMonths(ym, -1))} aria-label="Föregående månad" className={arrow}>
            <ChevronLeft aria-hidden className="size-[18px]" />
          </Link>
          <h1 className="flex-1 text-center text-[15px] font-extrabold">{formatYearMonth(ym)}</h1>
          <Link to={href(addMonths(ym, 1))} aria-label="Nästa månad" className={arrow}>
            <ChevronRight aria-hidden className="size-[18px]" />
          </Link>
        </div>
        {actions}
      </div>
      {statusLabel && <p className="text-center text-xs text-muted-foreground">{statusLabel}</p>}
      <div className="flex justify-center">{children}</div>
    </div>
  )
}
