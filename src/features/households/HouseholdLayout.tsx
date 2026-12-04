import { useEffect } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '@/shared/api/apiError'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { useHousehold } from './api/useHouseholds'
import { HouseholdSwitcher } from './components/HouseholdSwitcher'
import { UserMenu } from './components/UserMenu'
import { MobileNavDrawer } from './navigation/MobileNavDrawer'
import { SectionNav } from './navigation/SectionNav'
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
      <div className="p-6">
        <ErrorRetry error={error} onRetry={() => void refetch()} />
      </div>
    )
  if (!household) return <p className="p-6 text-muted-foreground">Laddar…</p>

  return (
    <CurrentHouseholdContext.Provider value={household}>
      <div className="min-h-screen lg:flex">
        <header className="flex items-center justify-between border-b px-2 py-2 lg:hidden">
          <div className="flex items-center gap-1">
            <MobileNavDrawer householdId={household.id} />
            <HouseholdSwitcher />
          </div>
          <UserMenu />
        </header>
        <aside className="hidden w-64 shrink-0 flex-col gap-4 border-r p-4 lg:flex">
          <HouseholdSwitcher />
          <SectionNav householdId={household.id} />
          <UserMenu />
        </aside>
        <main className="flex-1 p-4">
          <Outlet />
        </main>
      </div>
    </CurrentHouseholdContext.Provider>
  )
}
