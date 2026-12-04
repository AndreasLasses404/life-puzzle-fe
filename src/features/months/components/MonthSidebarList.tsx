import { NavLink } from 'react-router-dom'
import { formatYearMonthTitle } from '@/shared/domain/yearMonth'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { useMonths } from '../api/useMonths'

export function MonthSidebarList({ householdId }: { householdId: string }) {
  const { data: months, error, refetch } = useMonths(householdId)
  if (error && !months) return <ErrorRetry error={error} onRetry={() => void refetch()} />
  if (!months) return <p className="text-sm text-muted-foreground">Laddar…</p>
  return (
    <ul className="flex flex-col gap-1">
      {months.map((m) => (
        <li key={m.id}>
          <NavLink
            to={paths.economyMonth(householdId, m)}
            className="block rounded-md px-3 py-2 text-sm hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:font-medium"
          >
            {formatYearMonthTitle(m)}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}
