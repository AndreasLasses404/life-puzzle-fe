import { createContext, useContext } from 'react'
import type { HouseholdRealtimeStatus } from './useHouseholdRealtime'

export const HouseholdRealtimeStatusContext = createContext<HouseholdRealtimeStatus>('connecting')

/** Live connection status of the Inköpslista section. */
export function useHouseholdRealtimeStatus(): HouseholdRealtimeStatus {
  return useContext(HouseholdRealtimeStatusContext)
}
