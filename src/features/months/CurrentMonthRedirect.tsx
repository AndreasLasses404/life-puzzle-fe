import { Navigate } from 'react-router-dom'
import { currentYearMonth } from '@/shared/domain/yearMonth'
import { paths } from '@/shared/routes/paths'
import { useCurrentHousehold } from '@/features/households/CurrentHouseholdContext'

/** Economy section landing: the current month. */
export function CurrentMonthRedirect() {
  const { id } = useCurrentHousehold()
  return <Navigate to={paths.economyMonth(id, currentYearMonth())} replace />
}
