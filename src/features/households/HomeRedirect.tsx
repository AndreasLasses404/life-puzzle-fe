import { Navigate } from 'react-router-dom'
import { useAcceptPendingInvitations } from '@/features/invitations/api/useAcceptPendingInvitations'
import { currentYearMonth, toRouteParam } from '@/shared/domain/yearMonth'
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
  const { data: households } = useHouseholds()
  if (!households) return <Loading />

  const target = households.find((h) => h.id === getLastHouseholdId()) ?? households[0]
  if (!target) return <Navigate to="/nytt-hushall" replace />
  return <Navigate to={`/hushall/${target.id}/manad/${toRouteParam(currentYearMonth())}`} replace />
}
