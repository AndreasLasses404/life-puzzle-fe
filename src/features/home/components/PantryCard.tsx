import { Link } from 'react-router-dom'
import { useNeedsAttention, usePantryItems } from '@/features/pantry/api/usePantryItems'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { cardTitle, smallCard } from './cardStyles'

/** How many pantry items need attention, and how many are tracked in all. */
export function PantryCard({ householdId }: { householdId: string }) {
  const attention = useNeedsAttention(householdId)
  const pantry = usePantryItems(householdId)

  if ((!attention.data && attention.error) || (!pantry.data && pantry.error)) {
    const failed = [
      !attention.data && attention.error ? attention : undefined,
      !pantry.data && pantry.error ? pantry : undefined,
    ].filter((query) => query !== undefined)
    return (
      <div className={smallCard}>
        <span className={cardTitle}>Skafferi</span>
        <ErrorRetry
          error={failed[0].error}
          onRetry={() => {
            for (const query of failed) void query.refetch()
          }}
        />
      </div>
    )
  }
  if (!attention.data || !pantry.data) return <Skeleton className="h-32 rounded-[18px]" />

  const alerts = attention.data.totalCount
  return (
    <Link to={paths.pantry(householdId)} className={smallCard}>
      <span className={cardTitle}>Skafferi</span>
      <span className="text-[22px] font-extrabold tabular-nums">
        {alerts === 1 ? '1 varning' : `${alerts} varningar`}
      </span>
      <span className="text-xs text-muted-foreground">{`${pantry.data.length} varor`}</span>
    </Link>
  )
}
