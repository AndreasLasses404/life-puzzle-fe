import { useEffect } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '@/shared/api/apiError'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
import { HouseholdRealtime } from './realtime/HouseholdRealtime'
import { useHousehold } from './api/useHouseholds'
import { BottomNav } from './navigation/BottomNav'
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
      <HouseholdRealtime householdId={household.id}>
        <div className="mx-auto min-h-dvh max-w-md pb-(--bottom-nav-h)">
          <main className="px-5 pt-7 pb-6">
            <Outlet />
          </main>
          <BottomNav householdId={household.id} />
        </div>
      </HouseholdRealtime>
    </CurrentHouseholdContext.Provider>
  )
}
