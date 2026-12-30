import { useMembers } from '@/features/members/api/useMembers'
import { memberNameMap } from '@/features/members/memberNames'
import type { YearMonth } from '@/shared/domain/yearMonth'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { useMonths } from '../api/useMonths'
import { sortMonthsNewestFirst } from '../domain/sortMonthsNewestFirst'
import { MonthHistoryCard } from './MonthHistoryCard'

interface Props {
  householdId: string
  /** The route's month, outlined in the list. */
  current: YearMonth
}

/** Every month of the household, newest first. Uses the months list only; no per-month request. */
export function MonthHistoryList({ householdId, current }: Props) {
  const months = useMonths(householdId)
  const members = useMembers(householdId)
  if (months.error && !months.data) {
    return <ErrorRetry error={months.error} onRetry={() => void months.refetch()} />
  }
  if (!months.data) {
    return (
      <div className="flex flex-col gap-3 py-2" aria-busy="true" aria-label="Laddar">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28 w-full rounded-[18px]" />
        ))}
      </div>
    )
  }
  if (months.data.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Inga månader än</p>
  }
  const memberNames = memberNameMap(members.data ?? [])
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {sortMonthsNewestFirst(months.data).map((month) => (
          <li key={month.id}>
            <MonthHistoryCard
              householdId={householdId}
              month={month}
              memberNames={memberNames}
              current={month.year === current.year && month.month === current.month}
            />
          </li>
        ))}
      </ul>
      <p className="text-center text-xs text-muted-foreground">
        Tryck på en månad för att öppna den
      </p>
    </div>
  )
}
