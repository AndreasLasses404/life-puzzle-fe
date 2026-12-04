import { Navigate, useParams } from 'react-router-dom'
import { paths } from '@/shared/routes/paths'

/** Keeps pre-sections bookmarks (`/hushall/:id/manad/:yearMonth`) working. */
export function LegacyMonthRedirect() {
  const { householdId = '', yearMonth = '' } = useParams()
  return <Navigate to={paths.economyMonth(householdId, yearMonth)} replace />
}
