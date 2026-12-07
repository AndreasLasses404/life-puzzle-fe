import { Link } from 'react-router-dom'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { useMembers } from '@/features/members/api/useMembers'
import { useGroceryList, useGroceryLists } from '@/features/grocery-lists/api/useGroceryLists'
import { partitionItems } from '@/features/grocery-lists/domain/groceryCache'
import { getLastGroceryListId, pickDefaultList } from '@/features/grocery-lists/lastGroceryList'
import { newListSearch } from '@/features/grocery-lists/newListParam'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { Skeleton } from '@/shared/ui/skeleton'
import { cardTitle, smallCard } from './cardStyles'

/** Items left in the last used (else newest) grocery list. Not live: refreshes like any query. */
export function GroceryCard({ householdId }: { householdId: string }) {
  const { memberId } = useCurrentHousehold()
  const members = useMembers(householdId)
  const lists = useGroceryLists(householdId)
  const picked = lists.data
    ? pickDefaultList(lists.data, getLastGroceryListId(householdId))
    : undefined
  const list = useGroceryList(householdId, picked?.id ?? '', { enabled: picked !== undefined })

  if (lists.error && !lists.data)
    return (
      <div className={smallCard}>
        <span className={cardTitle}>Inköpslista</span>
        <ErrorRetry error={lists.error} onRetry={() => void lists.refetch()} />
      </div>
    )
  if (!lists.data) return <Skeleton className="h-32 rounded-[18px]" />
  if (!picked)
    return (
      <Link to={`${paths.groceryLists(householdId)}${newListSearch}`} className={smallCard}>
        <span className={cardTitle}>Inköpslista</span>
        <span className="text-lg font-extrabold">Ingen lista än</span>
        <span className="text-xs text-muted-foreground">Tryck för att skapa en</span>
      </Link>
    )

  const shopperId = picked.shopperMemberId ?? null
  const shopperName =
    shopperId === null
      ? undefined
      : shopperId === memberId
        ? 'Du'
        : members.data?.find((m) => m.id === shopperId)?.name
  const items = list.data?.items
  const { toBuy, checked } = partitionItems(items ?? [])
  const total = items?.length ?? 0
  return (
    <Link to={paths.groceryList(householdId, picked.id)} className={smallCard}>
      <span className={cardTitle}>Inköpslista</span>
      {list.error && !list.data ? (
        <span className="text-sm text-muted-foreground">Kunde inte hämta listan</span>
      ) : items === undefined ? (
        <Skeleton className="h-12" />
      ) : (
        <>
          <span className="text-[22px] font-extrabold">{`${toBuy.length} kvar`}</span>
          <span className="my-1 block h-1.5 overflow-hidden rounded-full bg-secondary">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: total === 0 ? 0 : `${(checked.length / total) * 100}%` }}
            />
          </span>
          <span className="text-xs text-muted-foreground">
            {`${checked.length} av ${total} avbockade · ${picked.name}`}
          </span>
        </>
      )}
      {shopperName ? (
        <span className="text-xs text-muted-foreground">{`${shopperName} handlar`}</span>
      ) : null}
    </Link>
  )
}
