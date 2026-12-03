import { Navigate } from 'react-router-dom'
import { useAcceptPendingInvitations } from '@/features/invitations/api/useAcceptPendingInvitations'
import { currentYearMonth, toRouteParam } from '@/shared/domain/yearMonth'
import { errorMessage } from '@/shared/i18n/errorMessages'
import { Button } from '@/shared/ui/button'
import { useHouseholds } from './api/useHouseholds'
import { getLastHouseholdId } from './lastHousehold'

function Loading() {
  return <p className="p-6 text-muted-foreground">Laddar…</p>
}

export function HomeRedirect() {
  const { done } = useAcceptPendingInvitations()
  if (!done) return <Loading />
  return <RedirectToHousehold />
}

function RedirectToHousehold() {
  const { data: households, error, refetch } = useHouseholds()
  if (error)
    return (
      <div className="flex flex-col items-start gap-4 p-6">
        <p role="alert">{errorMessage(error)}</p>
        <Button onClick={() => void refetch()}>Försök igen</Button>
      </div>
    )
  if (!households) return <Loading />

  const target = households.find((h) => h.id === getLastHouseholdId()) ?? households[0]
  if (!target) return <Navigate to="/nytt-hushall" replace />
  return <Navigate to={`/hushall/${target.id}/manad/${toRouteParam(currentYearMonth())}`} replace />
}
