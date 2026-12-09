import { useCallback, type ReactNode } from 'react'
import { useAuth } from '@/shared/auth/useAuth'
import { env } from '@/shared/config/env'
import { createHouseholdHubConnection } from './householdHub'
import { HouseholdHubContext, type HouseholdHubFactory } from './householdHubContext'

/** Supplies how to open a hub connection: the real SignalR hub unless `createConnection` is given. */
export function HouseholdHubProvider({
  createConnection,
  children,
}: {
  createConnection?: HouseholdHubFactory
  children: ReactNode
}) {
  const { getIdToken } = useAuth()
  const createReal = useCallback(
    () => createHouseholdHubConnection({ baseUrl: env.apiBaseUrl, getToken: getIdToken }),
    [getIdToken],
  )
  return (
    <HouseholdHubContext.Provider value={createConnection ?? createReal}>
      {children}
    </HouseholdHubContext.Provider>
  )
}
