import { Link } from 'react-router-dom'
import { useNeedsAttention } from '@/features/pantry/api/usePantryItems'
import { PantryBadges } from '@/features/pantry/components/PantryBadges'
import { selectAttentionRows } from '@/features/pantry/domain/pantryCache'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { cardTitle } from './cardStyles'

const MAX_ROWS = 3

/** Pantry items that are expiring or running low; hidden when there are none. */
export function NeedsAttentionCard({ householdId }: { householdId: string }) {
  const { data, error, refetch } = useNeedsAttention(householdId)

  if (!data && error)
    return (
      <div className="flex flex-col gap-1 rounded-[18px] bg-card p-3.5 text-foreground">
        <span className={cardTitle}>Behöver åtgärd</span>
        <ErrorRetry error={error} onRetry={() => void refetch()} />
      </div>
    )
  if (!data) return <Skeleton className="h-32 rounded-[18px]" />
  if (data.totalCount === 0) return null

  return (
    <Link
      to={paths.pantry(householdId)}
      className="flex flex-col gap-2 rounded-[18px] bg-card p-3.5 text-foreground"
    >
      <span className="flex items-center justify-between">
        <span className={cardTitle}>Behöver åtgärd</span>
        <span className="rounded-full bg-warn px-2 py-0.5 text-xs font-bold text-warn-foreground">
          {data.totalCount}
        </span>
      </span>
      <ul className="flex flex-col gap-1.5">
        {selectAttentionRows(data.items, MAX_ROWS).map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-sm font-medium">{item.name}</span>
            <span className="flex shrink-0 items-center gap-1">
              <PantryBadges item={item} />
            </span>
          </li>
        ))}
      </ul>
    </Link>
  )
}
