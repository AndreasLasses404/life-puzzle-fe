import { useId } from 'react'
import { Link } from 'react-router-dom'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { useMembers } from '@/features/members/api/useMembers'
import type { GroceryListResponse } from '@/shared/api/types'
import { paths } from '@/shared/routes/paths'
import { Button } from '@/shared/ui/button'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { useGroceryLists } from './api/useGroceryLists'
import {
  activeLists,
  completedByText,
  doneListsByMonth,
  formatListDate,
  progressFraction,
  shopperText,
} from './domain/groceryOverview'
import { newListSearch } from './newListParam'

const rowClass = 'flex flex-col gap-1 rounded-[20px] bg-card px-4 py-3'

/** Section landing: all lists, the active ones with progress, the done ones grouped by month. */
export function GroceryListsHome() {
  const { id: householdId } = useCurrentHousehold()
  const { data: lists, error, refetch } = useGroceryLists(householdId)
  const { data: members } = useMembers(householdId)
  const activeHeadingId = useId()
  const doneHeadingId = useId()

  if (error && !lists) return <ErrorRetry error={error} onRetry={() => void refetch()} />
  if (!lists) return <p className="text-muted-foreground">Laddar…</p>

  if (lists.length === 0)
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-12 text-center">
        <h1 className="text-xl font-semibold">Inga inköpslistor än</h1>
        <Button asChild>
          <Link to={{ search: newListSearch }}>Skapa lista</Link>
        </Button>
      </div>
    )

  const active = activeLists(lists)
  const doneGroups = doneListsByMonth(lists)

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Inköpslistor</h1>
          <p className="text-sm text-muted-foreground">{`${active.length} aktiva listor · delas med alla`}</p>
        </div>
        <Button asChild size="sm">
          <Link to={{ search: newListSearch }}>Ny inköpslista</Link>
        </Button>
      </header>
      {active.length > 0 && (
        <section aria-labelledby={activeHeadingId} className="flex flex-col gap-2">
          <h2 id={activeHeadingId} className="px-1 text-sm font-medium text-muted-foreground">
            Aktiva
          </h2>
          <ul className="flex flex-col gap-2">
            {active.map((list) => (
              <li key={list.id}>
                <ActiveListLink householdId={householdId} list={list} members={members} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {doneGroups.length > 0 && (
        <section aria-labelledby={doneHeadingId} className="flex flex-col gap-3">
          <h2 id={doneHeadingId} className="px-1 text-sm font-medium text-muted-foreground">
            Tidigare listor
          </h2>
          {doneGroups.map((group) => (
            <div key={group.key} className="flex flex-col gap-2">
              <h3 className="px-1 text-xs font-medium text-muted-foreground">{group.heading}</h3>
              <ul className="flex flex-col gap-2">
                {group.lists.map((list) => (
                  <li key={list.id}>
                    <DoneListLink householdId={householdId} list={list} members={members} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

type Members = { id: string; name: string }[] | undefined

function ActiveListLink({
  householdId,
  list,
  members,
}: {
  householdId: string
  list: GroceryListResponse
  members: Members
}) {
  const fraction = progressFraction(list.checkedItemCount, list.itemCount)
  return (
    <Link to={paths.groceryList(householdId, list.id)} className={rowClass}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{list.name}</span>
        <span className="text-xs text-muted-foreground">{formatListDate(list.createdAtUtc)}</span>
      </span>
      <span
        role="progressbar"
        aria-label={`Framsteg ${list.name}`}
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={fraction}
        className="block h-1.5 overflow-hidden rounded-full bg-secondary"
      >
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${fraction * 100}%` }}
        />
      </span>
      <span className="text-xs text-muted-foreground">
        {`${list.checkedItemCount} av ${list.itemCount} köpta · ${shopperText(list.shopperMemberId, members)}`}
      </span>
    </Link>
  )
}

function DoneListLink({
  householdId,
  list,
  members,
}: {
  householdId: string
  list: GroceryListResponse
  members: Members
}) {
  return (
    <Link to={paths.groceryList(householdId, list.id)} className={rowClass}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-semibold">{list.name}</span>
        <span className="text-xs text-muted-foreground">
          {formatListDate(list.completedAtUtc ?? list.createdAtUtc)}
        </span>
      </span>
      <span className="text-xs text-muted-foreground">
        {`${list.itemCount} varor · ${completedByText(list.completedByMemberId, members)}`}
      </span>
    </Link>
  )
}
