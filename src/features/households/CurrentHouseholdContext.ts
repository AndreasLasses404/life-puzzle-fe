import { createContext, useContext } from 'react'
import type { HouseholdResponse } from '@/shared/api/types'

export const CurrentHouseholdContext = createContext<HouseholdResponse | null>(null)

export function useCurrentHousehold(): HouseholdResponse {
  const household = useContext(CurrentHouseholdContext)
  if (!household) throw new Error('useCurrentHousehold must be used within HouseholdLayout')
  return household
}
