import { Link, NavLink } from 'react-router-dom'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { useGroceryLists } from '../api/useGroceryLists'
import { newListSearch } from '../newListParam'

const itemClass =
  'block rounded-md px-3 py-2 text-sm hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:font-medium'

/** The household's grocery lists (newest first) under the section entry, plus "+ Ny lista". */
export function GroceryListsNav({ householdId }: { householdId: string }) {
  const { data: lists, error, refetch } = useGroceryLists(householdId)
  if (error && !lists) return <ErrorRetry error={error} onRetry={() => void refetch()} />
  if (!lists) return <p className="text-sm text-muted-foreground">Laddar…</p>
  return (
    <ul className="flex flex-col gap-1">
      {lists.map((list) => (
        <li key={list.id}>
          <NavLink to={paths.groceryList(householdId, list.id)} className={itemClass}>
            {list.name}
          </NavLink>
        </li>
      ))}
      <li>
        {/* A link, not a button: the burger menu closes on link clicks. */}
        <Link
          to={{ search: newListSearch }}
          className="block rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent"
        >
          + Ny lista
        </Link>
      </li>
    </ul>
  )
}
