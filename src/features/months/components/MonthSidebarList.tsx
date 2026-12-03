import { NavLink } from 'react-router-dom'
import { formatYearMonthTitle, toRouteParam } from '@/shared/domain/yearMonth'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { useMonths } from '../api/useMonths'

export function MonthSidebarList({ householdId }: { householdId: string }) {
  const { data: months, error } = useMonths(householdId)
  if (error) return <p role="alert">{errorMessage(error)}</p>
  if (!months) return <p className="text-sm text-muted-foreground">Laddar…</p>
  return (
    <ul className="flex flex-col gap-1">
      {months.map((m) => (
        <li key={m.id}>
          <NavLink
            to={`/hushall/${householdId}/manad/${toRouteParam(m)}`}
            className="block rounded-md px-3 py-2 text-sm hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:font-medium"
          >
            {formatYearMonthTitle(m)}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}
