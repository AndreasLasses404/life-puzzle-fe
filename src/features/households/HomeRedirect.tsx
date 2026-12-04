import { Navigate } from 'react-router-dom'
import { useAcceptPendingInvitations } from '@/features/invitations/api/useAcceptPendingInvitations'
import { paths } from '@/shared/routes/paths'
import { ErrorRetry } from '@/shared/ui/ErrorRetry'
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
      <div className="p-6">
        <ErrorRetry error={error} onRetry={() => void refetch()} />
      </div>
    )
  if (!households) return <Loading />

  const target = households.find((h) => h.id === getLastHouseholdId()) ?? households[0]
  if (!target) return <Navigate to="/nytt-hushall" replace />
  return <Navigate to={paths.household(target.id)} replace />
}
