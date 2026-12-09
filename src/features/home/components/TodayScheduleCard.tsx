import { Link } from 'react-router-dom'
import { useMembers } from '@/features/members/api/useMembers'
import { useWeekOccurrences } from '@/features/schedule/api/useScheduleOccurrences'
import { colorOf, memberColorMap } from '@/features/schedule/domain/memberColors'
import { formatOccurrenceTime, occurrencesOnDay } from '@/features/schedule/domain/occurrences'
import { scheduleSearch } from '@/features/schedule/domain/scheduleView'
import { startOfDay } from '@/shared/domain/localDateTime'
import { cn } from '@/shared/lib/cn'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { cardTitle } from './cardStyles'

const MAX_SHOWN = 3
const card = 'flex flex-col gap-2 rounded-[18px] bg-card p-3.5 text-foreground'

/** Today's first occurrences. Reads the same week query as the schedule page, so the cache is shared. */
export function TodayScheduleCard({ householdId }: { householdId: string }) {
  const today = startOfDay(new Date())
  const members = useMembers(householdId)
  const week = useWeekOccurrences(householdId, today)

  if (week.isPending) return <Skeleton className="h-28 rounded-[18px]" />
  if (week.isError && !week.data)
    return (
      <div className={card}>
        <span className={cardTitle}>Idag</span>
        <ErrorRetry error={week.error} onRetry={() => void week.refetch()} />
      </div>
    )

  const colors = memberColorMap(members.data ?? [])
  const todays = occurrencesOnDay(week.data ?? [], today)
  const shown = todays.slice(0, MAX_SHOWN)
  const more = todays.length - shown.length

  return (
    <Link to={`${paths.schedule(householdId)}${scheduleSearch(today, 'dag')}`} className={card}>
      <span className={cardTitle}>Idag</span>
      {shown.length === 0 ? (
        <span className="text-base font-bold">Inget inplanerat</span>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {shown.map((o) => (
            <li key={`${o.scheduleEventId}-${o.start}`} className="flex items-center gap-2.5">
              <span
                aria-hidden
                className={cn('size-2.5 shrink-0 rounded-full', colorOf(colors, o.memberId).solid)}
              />
              <span className="w-24 shrink-0 text-sm text-muted-foreground">
                {formatOccurrenceTime(o)}
              </span>
              <span className="min-w-0 truncate text-sm font-bold">{o.title}</span>
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <span className="text-xs font-semibold text-primary">{`+${more} till`}</span>}
    </Link>
  )
}
