import { Link } from 'react-router-dom'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { nameOf } from '@/features/members/memberNames'
import { equalLeftOver } from '@/features/settlement/domain/equalLeftOver'
import { transferLabel } from '@/features/settlement/transferLabel'
import type { MonthListItemResponse } from '@/shared/api/types'
import { cn } from '@/shared/lib/cn'
import { formatYearMonth } from '@/shared/domain/yearMonth'
import { paths } from '@/shared/routes/paths'
import { formatMonthStatus, MonthStatus, toMonthStatus } from '../domain/monthStatus'

interface Props {
  householdId: string
  month: MonthListItemResponse
  memberNames: Map<string, string>
  /** The month the route points at: outlined and marked with `aria-current`. */
  current: boolean
}

const pillClass: Record<MonthStatus, string> = {
  [MonthStatus.Settled]: 'bg-primary text-primary-foreground',
  [MonthStatus.Open]: 'bg-warn text-warn-foreground',
  [MonthStatus.New]: 'bg-secondary text-secondary-foreground',
}

/** One month's outcome from the list response: status, what everyone keeps, transfers, food account. */
export function MonthHistoryCard({ householdId, month, memberNames, current }: Props) {
  const formatMoney = useFormatMoney()
  const keeps = equalLeftOver(month.settlement)
  const { transfers } = month.settlement
  const name = (id: string) =>
    nameOf(memberNames, id, month.settlement.members.find((m) => m.memberId === id)?.name)
  const status = toMonthStatus(month.status)
  return (
    <Link
      to={paths.economyMonth(householdId, month)}
      aria-current={current ? 'true' : undefined}
      className={cn('block rounded-[18px] bg-card p-4', current && 'ring-2 ring-primary')}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-extrabold">{formatYearMonth(month)}</span>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', pillClass[status])}>
          {formatMonthStatus(month.status, null, month)}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Alla behåller</dt>
          <dd className="font-bold tabular-nums">{keeps === null ? '–' : formatMoney(keeps)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Överföring</dt>
          <dd className="font-bold">
            {transfers.length === 0 ? (
              'Ingen'
            ) : (
              <ul className="flex flex-col gap-0.5">
                {transfers.map((t) => (
                  <li key={`${t.fromMemberId}-${t.toMemberId}`} className="tabular-nums">
                    {`${transferLabel(t, name)} ${formatMoney(t.amount)}`}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Matkonto</dt>
          <dd className="font-bold tabular-nums">{formatMoney(month.foodBudget)}</dd>
        </div>
      </dl>
    </Link>
  )
}
