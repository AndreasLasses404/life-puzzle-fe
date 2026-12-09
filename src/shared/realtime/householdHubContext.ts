import { createContext, useContext } from 'react'
import type { HouseholdHubConnection } from './householdHub'

export type HouseholdHubFactory = () => HouseholdHubConnection

export const HouseholdHubContext = createContext<HouseholdHubFactory | null>(null)

export function useHouseholdHubFactory(): HouseholdHubFactory {
  const factory = useContext(HouseholdHubContext)
  if (!factory) throw new Error('useHouseholdHubFactory must be used within a HouseholdHubProvider')
  return factory
}
