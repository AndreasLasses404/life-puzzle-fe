import type { ReactNode } from 'react'
import { HouseholdRealtimeStatusContext } from './HouseholdRealtimeStatusContext'
import { useHouseholdRealtime } from './useHouseholdRealtime'

/**
 * Opens the household's one hub connection while mounted and shares its status with the pages
 * below. Keyed per household, so switching household reconnects.
 */
export function HouseholdRealtime({
  householdId,
  children,
}: {
  householdId: string
  children: ReactNode
}) {
  return (
    <HouseholdRealtimeConnection key={householdId} householdId={householdId}>
      {children}
    </HouseholdRealtimeConnection>
  )
}

function HouseholdRealtimeConnection({
  householdId,
  children,
}: {
  householdId: string
  children: ReactNode
}) {
  const status = useHouseholdRealtime(householdId)
  return (
    <HouseholdRealtimeStatusContext.Provider value={status}>
      {children}
    </HouseholdRealtimeStatusContext.Provider>
  )
}
