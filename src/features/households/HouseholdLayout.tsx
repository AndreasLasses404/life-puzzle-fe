import { useEffect } from 'react'
import { Link, Outlet, useNavigate, useParams } from 'react-router-dom'
import { MonthSidebarList } from '@/features/months/components/MonthSidebarList'
import { ApiError } from '@/shared/api/apiError'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { Button } from '@/shared/ui/button'
import { useHousehold } from './api/useHouseholds'
import { HouseholdSwitcher } from './components/HouseholdSwitcher'
import { UserMenu } from './components/UserMenu'
import { CurrentHouseholdContext } from './CurrentHouseholdContext'
import { setLastHouseholdId } from './lastHousehold'

export function HouseholdLayout() {
  const { householdId = '' } = useParams()
  const navigate = useNavigate()
  const { data: household, error, refetch } = useHousehold(householdId)
  const notFound = error instanceof ApiError && error.status === 404

  useEffect(() => {
    if (notFound) void navigate('/', { replace: true })
  }, [notFound, navigate])

  useEffect(() => {
    if (household) setLastHouseholdId(household.id)
  }, [household])

  if (!household && error && !notFound)
    return (
      <div className="flex flex-col items-start gap-4 p-6">
        <p role="alert">{errorMessage(error)}</p>
        <Button onClick={() => void refetch()}>Försök igen</Button>
      </div>
    )
  if (!household) return <p className="p-6 text-muted-foreground">Laddar…</p>

  return (
    <CurrentHouseholdContext.Provider value={household}>
      <div className="min-h-screen lg:flex">
        <header className="flex items-center justify-between border-b px-2 py-2 lg:hidden">
          <HouseholdSwitcher />
          <UserMenu />
        </header>
        <aside className="hidden w-64 shrink-0 flex-col gap-4 border-r p-4 lg:flex">
          <nav aria-label="Hushåll" className="flex flex-1 flex-col gap-4">
            <HouseholdSwitcher />
            <MonthSidebarList householdId={household.id} />
            <Link
              to={`/hushall/${household.id}/installningar`}
              className="rounded-md px-3 py-2 text-sm hover:bg-accent"
            >
              Inställningar
            </Link>
          </nav>
          <UserMenu />
        </aside>
        <main className="flex-1 p-4">
          <Outlet />
        </main>
      </div>
    </CurrentHouseholdContext.Provider>
  )
}
