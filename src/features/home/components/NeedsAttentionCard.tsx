import { Link } from 'react-router-dom'
import { useFormatMoney } from '@/features/households/useFormatMoney'
import { useNeedsAttention } from '@/features/pantry/api/usePantryItems'
import { PantryBadges } from '@/features/pantry/components/PantryBadges'
import { selectAttentionRows } from '@/features/pantry/domain/pantryCache'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { cardTitle } from './cardStyles'

const MAX_ROWS = 3

/** A budget to-do shown below the pantry rows: send `amount` to the food account. */
export type FoodTodo = { amount: number; to: string }

/**
 * Pantry items that are expiring or running low, plus the food account transfer to-do
 * while the month is open. Hidden when there is neither.
 */
export function NeedsAttentionCard({
  householdId,
  foodTodo,
}: {
  householdId: string
  foodTodo?: FoodTodo
}) {
  const { data, error, refetch } = useNeedsAttention(householdId)
  const formatMoney = useFormatMoney()

  if (!data && !error && !foodTodo) return <Skeleton className="h-32 rounded-[18px]" />
  if (data && data.totalCount === 0 && !foodTodo) return null

  const count = data ? data.totalCount + (foodTodo ? 1 : 0) : undefined

  return (
    <section
      aria-labelledby="needs-attention-title"
      className="flex flex-col gap-2 rounded-[18px] bg-card p-3.5 text-foreground"
    >
      <div className="flex items-center justify-between">
        <h2 id="needs-attention-title" className={cardTitle}>
          Behöver åtgärd
        </h2>
        {count !== undefined && (
          <span className="rounded-full bg-warn px-2 py-0.5 text-xs font-bold text-warn-foreground">
            {count}
          </span>
        )}
      </div>
      {!data && error && <ErrorRetry error={error} onRetry={() => void refetch()} />}
      {!data && !error && <Skeleton className="h-16 rounded-xl" />}
      {data && data.totalCount > 0 && (
        <Link to={paths.pantry(householdId)} className="block text-foreground">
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
      )}
      {foodTodo && (
        <Link
          to={foodTodo.to}
          className="flex items-center justify-between gap-2 text-sm font-medium text-foreground"
        >
          <span className="min-w-0">{`Skicka ${formatMoney(foodTodo.amount)} till matkontot`}</span>
          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-primary">
            Att göra
          </span>
        </Link>
      )}
    </section>
  )
}
