import { Link, Navigate } from 'react-router-dom'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'
import { paths } from '@/shared/routes/paths'
import { Button } from '@/shared/ui/button'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { useGroceryLists } from './api/useGroceryLists'
import { getLastGroceryListId, pickDefaultList } from './lastGroceryList'
import { newListSearch } from './newListParam'

/** Section landing: the last used list, else the newest, else an empty state. */
export function GroceryListsHome() {
  const { id: householdId } = useCurrentHousehold()
  const { data: lists, error, refetch } = useGroceryLists(householdId)

  if (error && !lists) return <ErrorRetry error={error} onRetry={() => void refetch()} />
  if (!lists) return <p className="text-muted-foreground">Laddar…</p>

  const target = pickDefaultList(lists, getLastGroceryListId(householdId))
  if (target) return <Navigate to={paths.groceryList(householdId, target.id)} replace />

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-12 text-center">
      <h1 className="text-xl font-semibold">Inga inköpslistor än</h1>
      <Button asChild>
        <Link to={{ search: newListSearch }}>Skapa lista</Link>
      </Button>
    </div>
  )
}
